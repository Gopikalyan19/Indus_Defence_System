"""Model routing and inference adapters.

Two model slots are supported, each with its own API key:

* ``base_indus`` -> INDUS_API_KEY / INDUS_API_URL / INDUS_MODEL_NAME
* ``dslm``       -> DSLM_API_KEY  / DSLM_API_URL  / DSLM_MODEL_NAME

When a slot has no key or URL configured (and MOCK_WHEN_UNCONFIGURED=true),
the deterministic mock provider is used so the frontend works end-to-end
before the real models are connected.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

import httpx

from app.core.config import Settings, get_settings
from app.schemas.chat import ChatRequest, ModelId, ModelInfo, Quiz, TrainingAction

MODEL_LABELS: dict[ModelId, str] = {
    "base_indus": "Base Project Indus",
    "dslm": "Defence Training DSLM",
}

# Per-action answer budgets, a safety net above the longest trained answers (the DSLM stops on its own at the
# end of its answer). The served model generates ~2.4 tokens/s. Each is still capped by MAX_NEW_TOKENS.
ACTION_MAX_TOKENS: dict[TrainingAction, int] = {
    "explain_concept": 512,
    "explain_simpler": 220,
    "key_points": 300,
    "quiz_me": 300,
    "explain_wrong_answer": 320,
    "check_answer": 320,
}


class ModelError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass
class GenerationRequest:
    request: ChatRequest
    # OpenAI-style message list: [{"role": "system"|"user"|"assistant", "content": str}]
    messages: list[dict[str, str]] = field(default_factory=list)


@dataclass
class GenerationResult:
    answer: str
    quiz: Quiz | None = None
    mock: bool = False


class ModelProvider(Protocol):
    model_id: ModelId

    async def generate(self, gen: GenerationRequest) -> GenerationResult: ...


class RemoteModelProvider:
    """Calls a hosted/served model over HTTP using the configured API key.

    ADAPT HERE once the real Project Indus / DSLM serving API is known.
    The default request shape is an OpenAI-compatible chat-completions call;
    change ``_build_payload`` and ``_parse_answer`` if the endpoint differs.
    """

    model_id: ModelId

    def __init__(self, model_id: ModelId, api_url: str, api_key: str, model_name: str, settings: Settings):
        self.model_id = model_id
        self._api_url = api_url
        self._api_key = api_key
        self._model_name = model_name
        self._settings = settings

    def _build_payload(self, gen: GenerationRequest) -> dict:
        # Decoding as in the DSLM evaluation (VLLM_SERVING_PLAN.md step 5). repetition_penalty and
        # chat_template_kwargs are vLLM extras; without enable_thinking=false every answer opens with reasoning.
        return {
            "model": self._model_name,
            "messages": gen.messages,
            "max_tokens": min(ACTION_MAX_TOKENS[gen.request.action], self._settings.max_new_tokens),
            "temperature": self._settings.temperature,
            "repetition_penalty": 1.15,
            "chat_template_kwargs": {"enable_thinking": False},
        }

    @staticmethod
    def _parse_answer(data: object) -> str:
        # OpenAI-compatible
        if isinstance(data, dict) and data.get("choices"):
            choice = data["choices"][0]
            if isinstance(choice.get("message"), dict):
                return str(choice["message"].get("content", ""))
            if "text" in choice:
                return str(choice["text"])
        # Simple {"answer": "..."} or TGI-style {"generated_text": "..."}
        if isinstance(data, dict):
            for key in ("answer", "generated_text", "output", "response"):
                if isinstance(data.get(key), str):
                    return data[key]
        # Hugging Face inference style [{"generated_text": "..."}]
        if isinstance(data, list) and data and isinstance(data[0], dict):
            if isinstance(data[0].get("generated_text"), str):
                return data[0]["generated_text"]
        raise ModelError("model_bad_response", "The model service returned an unexpected response format.")

    async def generate(self, gen: GenerationRequest) -> GenerationResult:
        # ngrok-skip-browser-warning: skips ngrok's free-plan warning page; other servers ignore it
        headers = {"Content-Type": "application/json", "ngrok-skip-browser-warning": "true"}
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"
        try:
            async with httpx.AsyncClient(timeout=self._settings.request_timeout_seconds) as client:
                resp = await client.post(self._api_url, json=self._build_payload(gen), headers=headers)
        except httpx.TimeoutException as exc:
            raise ModelError("model_timeout", "The model service timed out.", 504) from exc
        except httpx.HTTPError as exc:
            raise ModelError("model_unreachable", "The model service could not be reached.", 502) from exc

        if resp.status_code in (401, 403):
            raise ModelError("model_auth_failed", "The model service rejected the configured API key.", 502)
        if resp.status_code >= 400:
            raise ModelError("model_error", f"The model service returned HTTP {resp.status_code}.", 502)

        answer = self._parse_answer(resp.json()).strip()
        if not answer:
            raise ModelError("model_empty_response", "The model returned an empty answer.")
        return GenerationResult(answer=answer)


def _slot(model_id: ModelId, s: Settings) -> tuple[str, str, str]:
    if model_id == "base_indus":
        return s.indus_api_url, s.indus_api_key.get_secret_value(), s.indus_model_name
    return s.dslm_api_url, s.dslm_api_key.get_secret_value(), s.dslm_model_name


def is_configured(model_id: ModelId, s: Settings | None = None) -> bool:
    s = s or get_settings()
    url, key, _ = _slot(model_id, s)
    return bool(url.strip()) and bool(key.strip())


def get_provider(model_id: ModelId) -> ModelProvider:
    s = get_settings()
    if is_configured(model_id, s):
        url, key, name = _slot(model_id, s)
        return RemoteModelProvider(model_id, url, key, name, s)
    if s.mock_when_unconfigured:
        from app.services.mock_service import MockModelProvider

        return MockModelProvider(model_id)
    raise ModelError(
        "model_unavailable",
        f"{MODEL_LABELS[model_id]} is not configured on the backend yet.",
        503,
    )


def list_models() -> list[ModelInfo]:
    s = get_settings()
    out: list[ModelInfo] = []
    for model_id, label in MODEL_LABELS.items():
        configured = is_configured(model_id, s)
        mode = "live" if configured else ("mock" if s.mock_when_unconfigured else "unavailable")
        out.append(ModelInfo(id=model_id, label=label, configured=configured, mode=mode))
    return out
