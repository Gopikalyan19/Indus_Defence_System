"""Builds the model prompt from the training controls and routes the request."""

import logging
import re
import time
import uuid

from app.core.config import get_settings
from app.schemas.chat import ChatRequest, ChatResponse, HistoryMessage, Language
from app.services import offline_cache, safety_service
from app.services.formatting import parse_quiz, parse_result, to_markdown
from app.services.model_service import GenerationRequest, ModelError, get_provider

log = logging.getLogger(__name__)

# The exact system prompt the DSLM adapter was trained and evaluated with (config.yaml in the training repo).
# vLLM passes it through as sent, so it must not be changed or extended.
SYSTEM_PROMPT = (
    "You are a technical training assistant for a synthetic, non-operational training demonstration. "
    "Teach generic concepts clearly at the learner's level, in the language requested."
)

# Level, language and action reach the model through the user turn, as the tag line it was trained on:
# "[Level: Beginner] [Language: Hindi] [Action: Explain Concept]".
_TAG_LEVEL = {"beginner": "Beginner", "technician": "Technician", "instructor": "Instructor"}
_TAG_LANGUAGE = {"en": "English", "hi": "Hindi"}
_TAG_ACTION = {
    "explain_concept": "Explain Concept",
    "explain_simpler": "Explain Simpler",
    "key_points": "Key Points",
    "quiz_me": "Quiz Me",
    "check_answer": "Check Answer",
    "explain_wrong_answer": "Check Answer",
}

# Actions trained as a follow-up to the previous exchange; every other action was trained as an opening turn,
# so it is sent without history (old answers in another language would otherwise pull the reply language).
_CONTEXT_ACTIONS = {"explain_simpler", "check_answer"}

_ANSWER_LETTER = re.compile(r"^\s*([A-D])\)")
_DEVANAGARI = re.compile(r"[ऀ-ॿ]")
_LATIN = re.compile(r"[A-Za-z]")
# A reasoning block, in case the server did not apply enable_thinking=false.
_THINKING = re.compile(r"^.*?</think>\s*", re.DOTALL)

# Model failures that mean "the model is not reachable right now", so a saved answer may stand in.
_OFFLINE_CODES = {"model_unreachable", "model_timeout", "model_error", "model_unavailable"}


def _validated_history(history: list[HistoryMessage]) -> list[HistoryMessage]:
    """Client history is untrusted: trim to the configured window and length."""
    s = get_settings()
    trimmed = history[-s.max_history_messages:]
    return [HistoryMessage(role=m.role, content=m.content[:4000]) for m in trimmed]


def _script_language(text: str) -> Language | None:
    """Rough language of a text from its script: mostly Devanagari -> "hi", mostly Latin -> "en"."""
    deva, latin = len(_DEVANAGARI.findall(text)), len(_LATIN.findall(text))
    if deva + latin == 0:
        return None
    return "hi" if deva > latin else "en"


def _context(req: ChatRequest) -> list[HistoryMessage]:
    """The previous exchange, for follow-up actions only, as in training."""
    if req.action not in _CONTEXT_ACTIONS:
        return []
    pair = req.history[-2:]
    if len(pair) != 2 or pair[0].role != "user" or pair[1].role != "assistant":
        return []
    # A simpler re-explanation after a language change starts fresh, so the old answer can't pull the language.
    if req.action == "explain_simpler" and _script_language(pair[1].content) not in (None, req.language):
        return []
    return pair


def _app_check(hi: bool, correct: bool) -> str:
    if hi:
        return "ऐप जाँच: यह उत्तर सही है।" if correct else "ऐप जाँच: यह उत्तर सही नहीं है।"
    return "App check: this answer is correct." if correct else "App check: this answer is not correct."


def _user_body(req: ChatRequest, has_context: bool) -> str:
    """The learner's turn, phrased like the trained examples for each action."""
    hi = req.language == "hi"
    topic = req.message.strip()
    answer = (req.learner_answer or "").strip()

    if req.action == "explain_simpler":
        if has_context:
            return "इसे और आसान बनाइए।" if hi else "Explain that more simply."
        return f'"{topic}" को और सरल भाषा में समझाइए।' if hi else f'Explain "{topic}" in simpler words.'
    if req.action == "key_points":
        return (
            f'"{topic}" के बारे में याद रखने योग्य सबसे महत्वपूर्ण बातें क्या हैं?'
            if hi
            else f'Summarise "{topic}" in a few key points.'
        )
    if req.action == "quiz_me":
        return (
            f'"{topic}" पर मुझसे एक बहुविकल्पीय प्रश्न पूछिए।'
            if hi
            else f'Ask me one multiple-choice question to check my knowledge of "{topic}".'
        )
    if req.action == "check_answer":
        m = _ANSWER_LETTER.match(answer)
        if m:
            body = f"मेरा उत्तर {m.group(1)} है।" if hi else f"My answer is {m.group(1)}."
        else:
            body = f"मेरा उत्तर: {answer}" if hi else f"My answer: {answer}"
        if req.answer_correct is not None:
            body += "\n" + _app_check(hi, req.answer_correct)
        return body
    if req.action == "explain_wrong_answer" and answer:
        # A free-text answer the learner says was wrong (no quiz on screen).
        parts = [f"विषय: {topic}" if hi else f"Topic: {topic}"]
        if req.quiz_question:
            parts.append(f"प्रश्न: {req.quiz_question}" if hi else f"Question: {req.quiz_question}")
        parts.append(f"मेरा उत्तर: {answer}" if hi else f"My answer: {answer}")
        parts.append(_app_check(hi, False))
        return "\n".join(parts)
    return topic


def build_messages(req: ChatRequest) -> list[dict[str, str]]:
    context = _context(req)
    tag = (
        f"[Level: {_TAG_LEVEL[req.learner_level]}] [Language: {_TAG_LANGUAGE[req.language]}] "
        f"[Action: {_TAG_ACTION[req.action]}]"
    )
    messages: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages += [{"role": m.role, "content": m.content} for m in context]
    messages.append({"role": "user", "content": f"{tag}\n{_user_body(req, bool(context))}"})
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

    try:
        provider = get_provider(req.model)
        result = await provider.generate(GenerationRequest(request=req, messages=build_messages(req)))
    except ModelError as exc:
        match = offline_cache.lookup(req) if exc.code in _OFFLINE_CODES else None
        if match is None:
            raise
        saved = match.response
        return ChatResponse(
            conversation_id=req.conversation_id,
            message_id=message_id,
            answer=saved["answer"],
            language=req.language,
            model=req.model,
            action=req.action,
            status=saved.get("status", "completed"),
            quiz=saved.get("quiz"),
            answer_correct=saved.get("answer_correct"),
            history_text=saved.get("history_text"),
            cached=True,
            cached_at=match.captured_at,
            cached_prompt=match.prompt,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
    if not result.mock:
        result.answer = _THINKING.sub("", result.answer, count=1).strip()

    if not safety_service.check_text(result.answer).allowed:
        log.info("Model output refused by scope check (conversation=%s)", req.conversation_id)
        return refused()

    answer, quiz, history_text, answer_correct = result.answer, result.quiz, None, None
    if not result.mock:
        # The DSLM answers in its trained plain-text formats: lift the quiz into clickable options and
        # turn the rest into Markdown. The raw text is kept for the history of follow-up turns.
        history_text = answer
        if req.action == "quiz_me":
            quiz, answer = parse_quiz(answer)
        answer = to_markdown(answer)
    if req.action in ("check_answer", "explain_wrong_answer"):
        answer_correct = parse_result(result.answer)
        if answer_correct is None:
            answer_correct = req.answer_correct

    return ChatResponse(
        conversation_id=req.conversation_id,
        message_id=message_id,
        answer=answer,
        language=req.language,
        model=req.model,
        action=req.action,
        status="completed",
        mock=result.mock,
        quiz=quiz,
        answer_correct=answer_correct,
        history_text=history_text,
        latency_ms=int((time.perf_counter() - started) * 1000),
    )
