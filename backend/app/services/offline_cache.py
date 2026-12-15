"""Saved real model answers, used when the live model cannot be reached (for demos without internet).

The file is the JSON written by ``scripts/capture_model_outputs.py``: each result holds the request that was sent
and the backend's full response. A question is answered from it when it means the same as a saved prompt or a
start-screen chip label:

1. the same text (ignoring case, extra spaces and punctuation), or
2. mostly the same key words: filler words ("explain", "what is", "क्या", "समझाइए"...) are dropped, simple plural
   and verb endings are folded ("works" -> "work"), and the overlap must reach ``MATCH_THRESHOLD`` (or every key
   word of a question with two or more of them appears in the saved prompt).

Only answers saved for the same action are used, so a follow-up (Quiz Me, Key Points, Explain Simpler) gets the
saved answer for that action on that topic, never the original answer again. A quiz pick (check_answer) must match
the saved option and quiz question exactly. A saved answer in the requested language is preferred, but another
language may stand in. Unrelated questions, and actions with nothing saved, find nothing and get the normal error.
"""

import json
import logging
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.schemas.chat import ChatRequest

log = logging.getLogger(__name__)

# Share of key words two questions must have in common (Dice coefficient) to count as the same question.
MATCH_THRESHOLD = 0.6
_SAME_LANGUAGE_BONUS = 0.05
_CONTAINED_SCORE = 0.85
# An exact text or chip-label match outranks a key-word match on the same topic.
_EXACT_SCORE = 1.02

_SYMBOLS = re.compile(r"[^\w\s]")
_SPACES = re.compile(r"\s+")
_STOPWORDS = frozenset(
    """
    a an the of in on to for and or is are was be it its this that these those my me i you your we us our
    what which who how why when where does do did can could would should will please tell give show explain
    describe define about some simple simply terms words short list one factor time new trainee way like
    क्या है हैं था थे के की का को में से और या पर एक यह वह इस उस कैसे कौन क्यों कब कहाँ होते होता होती
    करें करता करते करती कीजिए दीजिए समझाइए बताइए बताओ समझाओ मुझे मुझसे सरल शब्दों रूप तौर नए प्रशिक्षु किसी अर्थ
    """.split()
)
_SUFFIXES = ("ations", "ation", "ates", "ate", "ings", "ing", "ies", "es", "s")


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text).casefold().replace("-", "")
    return _SPACES.sub(" ", _SYMBOLS.sub(" ", text)).strip()


def _stem(word: str) -> str:
    if not word.isascii():
        return word
    for suffix in _SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[: -len(suffix)] + ("y" if suffix == "ies" else "")
    return word


def key_words(text: str) -> frozenset[str]:
    return frozenset(_stem(word) for word in normalize(text).split() if word not in _STOPWORDS)


@dataclass(frozen=True)
class _Entry:
    prompt: str
    language: str
    action: str
    response: dict[str, Any]
    captured_at: str | None
    texts: tuple[str, ...]
    words: tuple[frozenset[str], ...]
    quiz_question: str = ""


@dataclass(frozen=True)
class Match:
    response: dict[str, Any]
    prompt: str
    captured_at: str | None
    score: float


_entries: list[_Entry] = []
_loaded: tuple[Path, float] | None = None


def _load() -> None:
    """(Re)build the entries when the file appears or changes; a missing or broken file means no cache."""
    global _entries, _loaded
    path = Path(get_settings().offline_cache_path)
    try:
        mtime = path.stat().st_mtime
    except OSError:
        _entries, _loaded = [], None
        return
    if _loaded == (path, mtime):
        return
    try:
        document = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        log.warning("Offline cache %s could not be read: %s", path, exc)
        _entries, _loaded = [], (path, mtime)
        return

    entries = []
    for result in document.get("results", []):
        request, response = result.get("request") or {}, result.get("response") or {}
        if result.get("http_status") != 200 or not response.get("answer") or response.get("mock") or response.get("cached"):
            continue
        prompt = request.get("message", "")
        action = request.get("action", "")
        # A quiz pick is matched on its own text; a question also on its start-screen chip label.
        labels = (prompt,) if action == "check_answer" else (prompt, result.get("chip_label"))
        texts = tuple(text for text in labels if text)
        entries.append(_Entry(
            prompt=prompt,
            language=request.get("language", ""),
            action=action,
            response=response,
            captured_at=result.get("requested_at") or document.get("captured_at"),
            texts=tuple(normalize(text) for text in texts),
            words=tuple(key_words(text) for text in texts),
            quiz_question=normalize(request.get("quiz_question") or ""),
        ))
    _entries, _loaded = entries, (path, mtime)
    log.info("Offline cache loaded: %d saved answers from %s", len(entries), path)


def _score(question: str, words: frozenset[str], entry: _Entry) -> float:
    best = 0.0
    for text, saved_words in zip(entry.texts, entry.words):
        if question == text:
            return _EXACT_SCORE
        if words and saved_words:
            best = max(best, 2 * len(words & saved_words) / (len(words) + len(saved_words)))
            # A short question whose key words (two or more) all appear in a longer saved prompt.
            if len(words) >= 2 and words <= saved_words:
                best = max(best, _CONTAINED_SCORE)
    return best


def lookup(req: ChatRequest) -> Match | None:
    """The saved answer that best matches this question, or None when nothing is close enough."""
    if not get_settings().offline_cache_enabled:
        return None
    _load()
    candidates = [entry for entry in _entries if entry.action == req.action]
    best: tuple[float, _Entry] | None = None
    if req.action == "check_answer":
        # A quiz pick: the same option of the same quiz question, nothing looser.
        answer = normalize(req.learner_answer or req.message)
        quiz_question = normalize(req.quiz_question or "")
        for entry in candidates:
            if answer in entry.texts and (not quiz_question or quiz_question == entry.quiz_question):
                ranked = 1.0 + (_SAME_LANGUAGE_BONUS if entry.language == req.language else 0)
                if best is None or ranked > best[0]:
                    best = (ranked, entry)
        question, words = answer, frozenset()
    else:
        question, words = normalize(req.message), key_words(req.message)
        for entry in candidates:
            score = _score(question, words, entry)
            if score < MATCH_THRESHOLD:
                continue
            ranked = score + (_SAME_LANGUAGE_BONUS if entry.language == req.language else 0)
            if best is None or ranked > best[0]:
                best = (ranked, entry)
    if best is None:
        log.warning("Offline cache: no saved answer for \"%s\" (language=%s, action=%s)", req.message, req.language, req.action)
        return None
    entry = best[1]
    score = 1.0 if req.action == "check_answer" else min(_score(question, words, entry), 1.0)
    log.info("Offline cache: answered \"%s\" (%s) with the saved answer to \"%s\" (match %.2f)", req.message, req.action, entry.prompt, score)
    return Match(response=entry.response, prompt=entry.prompt, captured_at=entry.captured_at, score=round(score, 2))


def size() -> int:
    _load()
    return len(_entries)
