"""Builds the model prompt from the training controls and routes the request."""

import logging
import time
import uuid

from app.core.config import get_settings
from app.schemas.chat import ChatRequest, ChatResponse, HistoryMessage
from app.services import safety_service
from app.services.model_service import GenerationRequest, ModelError, get_provider

log = logging.getLogger(__name__)

_LEVEL_GUIDANCE = {
    "beginner": "The learner is a beginner. Avoid assuming prior knowledge, define terms and use one everyday analogy.",
    "technician": "The learner is a technician. Give a more technical conceptual explanation focused on principles, still non-operational.",
    "instructor": "The learner is an instructor. Provide teaching-oriented structure: objective, explanation, lesson flow and a knowledge check.",
}

_ACTION_GUIDANCE = {
    "explain_concept": "Provide a structured conceptual explanation of the learner's question.",
    "explain_simpler": "Re-explain the current topic more simply than before, using short sentences and an analogy.",
    "key_points": "Return a concise list of the five most important key points about the current topic.",
    "quiz_me": "Generate a short knowledge-check quiz (three questions with answers and brief explanations) on the current topic.",
    "explain_wrong_answer": (
        "The learner gave an incorrect or incomplete answer. Identify the misconception, correct it kindly, "
        "state the correct idea and suggest how to remember it."
    ),
}

_LANGUAGE_GUIDANCE = {
    "en": "Respond in English.",
    "hi": "Respond in Hindi (Devanagari). Keep key technical terms in English in brackets where helpful.",
}

SYSTEM_PROMPT = (
    "You are Defence Training DSLM, a bilingual technical trainer. You teach only generic, synthetic, "
    "non-sensitive and non-operational technical concepts (acoustics, navigation, communications, sensors, "
    "maintenance principles, safety practice, cybersecurity awareness and terminology). Never provide "
    "operational procedures, equipment-specific settings, real or classified information. Format answers in "
    "Markdown with clear headings or lists. Separate observation from assumption and state uncertainty."
)


def _validated_history(history: list[HistoryMessage]) -> list[HistoryMessage]:
    """Client history is untrusted: trim to the configured window and length."""
    s = get_settings()
    trimmed = history[-s.max_history_messages:]
    return [HistoryMessage(role=m.role, content=m.content[:4000]) for m in trimmed]


def build_messages(req: ChatRequest) -> list[dict[str, str]]:
    system = "\n".join(
        [
            SYSTEM_PROMPT,
            _LEVEL_GUIDANCE[req.learner_level],
            _ACTION_GUIDANCE[req.action],
            _LANGUAGE_GUIDANCE[req.language],
        ]
    )
    messages: list[dict[str, str]] = [{"role": "system", "content": system}]
    messages += [{"role": m.role, "content": m.content} for m in req.history]

    user = req.message
    if req.action == "explain_wrong_answer" and req.learner_answer:
        parts = []
        if req.quiz_question:
            parts.append(f"Quiz question: {req.quiz_question}")
        parts.append(f"My answer: {req.learner_answer}")
        parts.append(f"Topic: {req.message}")
        user = "\n".join(parts)
    messages.append({"role": "user", "content": user})
    return messages


async def handle_chat(req: ChatRequest) -> ChatResponse:
    s = get_settings()
    if len(req.message) > s.max_message_chars:
        raise ModelError(
            "message_too_long",
            f"Message exceeds the {s.max_message_chars}-character limit.",
            422,
        )

    req = req.model_copy(update={"history": _validated_history(req.history)})
    started = time.perf_counter()
    message_id = f"msg_{uuid.uuid4().hex[:12]}"

    def refused() -> ChatResponse:
        return ChatResponse(
            conversation_id=req.conversation_id,
            message_id=message_id,
            answer=safety_service.refusal_message(req.language),
            language=req.language,
            model=req.model,
            action=req.action,
            status="refused",
            latency_ms=int((time.perf_counter() - started) * 1000),
        )

    if not safety_service.check_text(" ".join(filter(None, [req.message, req.learner_answer]))).allowed:
        log.info("Request refused by scope check (conversation=%s)", req.conversation_id)
        return refused()

    provider = get_provider(req.model)
    result = await provider.generate(GenerationRequest(request=req, messages=build_messages(req)))

    if not safety_service.check_text(result.answer).allowed:
        log.info("Model output refused by scope check (conversation=%s)", req.conversation_id)
        return refused()

    return ChatResponse(
        conversation_id=req.conversation_id,
        message_id=message_id,
        answer=result.answer,
        language=req.language,
        model=req.model,
        action=req.action,
        status="completed",
        mock=result.mock,
        quiz=result.quiz,
        latency_ms=int((time.perf_counter() - started) * 1000),
    )
