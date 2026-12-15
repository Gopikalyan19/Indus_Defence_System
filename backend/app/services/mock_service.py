"""Deterministic mock model built from the synthetic training dataset.

Used whenever a model slot has no API key/URL configured, so the frontend can
be demonstrated end-to-end before Project Indus or the adapted DSLM is wired
in. Only ``train`` split records are used; validation and test records are
never read here.

The mock is illustrative only. It does not represent the real behaviour of
either model and must not be used for base-versus-adapted evaluation.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
from collections import defaultdict
from functools import lru_cache

from app.core.config import get_settings
from app.schemas.chat import ChatRequest, Language, ModelId, Quiz
from app.services.model_service import GenerationRequest, GenerationResult

log = logging.getLogger(__name__)

# Dataset uses "intermediate"; the UI calls the same level "technician".
_LEVEL_TO_DATASET = {"beginner": "beginner", "technician": "intermediate", "instructor": "instructor"}

# Broad keyword fallbacks when no concept name appears verbatim.
_KEYWORD_FALLBACK = {
    "sonar": "sound propagation",
    "underwater": "sound propagation",
    "acoustic": "sound propagation",
    "sound": "sound propagation",
    "echo": "acoustic reflection",
    "radar": "sensor fundamentals",
    "sensor": "sensor fundamentals",
    "radio": "communication",
    "antenna": "antenna fundamentals",
    "communication": "communication",
    "navigation": "navigation",
    "route": "route planning basics",
    "maintenance": "maintenance",
    "safety": "safe work practices",
    "cyber": "device security",
    "password": "password hygiene",
    "phishing": "phishing awareness",
    "noise": "noise",
    "frequency": "frequency basics",
    "signal": "signal",
    # Hindi keywords
    "ध्वनि": "sound propagation",
    "पानी के भीतर": "sound propagation",
    "परावर्तन": "acoustic reflection",
    "रडार": "sensor fundamentals",
    "सेंसर": "sensor fundamentals",
    "संचार": "communication",
    "रेडियो": "communication",
    "नेविगेशन": "navigation",
    "मार्ग": "route planning basics",
    "रखरखाव": "maintenance",
    "सुरक्षा": "safe work practices",
    "साइबर": "device security",
    "पासवर्ड": "password hygiene",
    "शोर": "noise",
    "आवृत्ति": "frequency basics",
    "संकेत": "signal",
}

_DEF_PREFIXES = {
    "en": (
        "Definition:", "Concept:", "English:", "Simple explanation:", "Technician-level overview:",
        "1. Learn the definition:", "- 2 points: states the central concept correctly:",
    ),
    "hi": (
        "परिभाषा:", "अवधारणा:", "हिंदी:", "सरल व्याख्या:", "तकनीशियन स्तर का परिचय:",
        "1. परिभाषा सीखें:", "- 2 अंक: मुख्य अवधारणा सही बताई:",
    ),
}


def _norm(text: str) -> str:
    return re.sub(r"[\s\-_]+", " ", text.lower()).strip()


def _first_sentence(text: str) -> str:
    m = re.match(r"(.+?[.।])(\s|$)", text.strip())
    return (m.group(1) if m else text).strip()


def _stable_int(*parts: str) -> int:
    return int(hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:8], 16)


class KnowledgeBase:
    def __init__(self, records: list[dict]):
        self.by_key: dict[tuple[str, str, str], list[dict]] = defaultdict(list)
        self.definitions: dict[tuple[str, str], str] = {}
        self.domain_of: dict[str, str] = {}
        for r in records:
            concept = r["concept"]
            self.domain_of[concept] = r["domain"]
            self.by_key[(concept, r["task"], r["language"])].append(r)
            self._collect_definition(concept, r)
        for recs in self.by_key.values():
            recs.sort(key=lambda r: r["id"])
        # Longest names first so "signal-to-noise ratio" wins over "signal".
        self.concepts = sorted(self.domain_of, key=len, reverse=True)

    def _collect_definition(self, concept: str, record: dict) -> None:
        for line in record["response"].splitlines():
            line = line.strip()
            # Key-points lists open with the definition: "1. <definition>"
            if record["task"] == "key_points" and line.startswith("1. ") and record["language"] in _DEF_PREFIXES:
                self.definitions.setdefault((concept, record["language"]), line[3:].strip())
            for lang, prefixes in _DEF_PREFIXES.items():
                if (concept, lang) in self.definitions:
                    continue
                for p in prefixes:
                    if line.startswith(p):
                        body = line[len(p):].strip()
                        if body:
                            self.definitions[(concept, lang)] = body
                        break

    def definition(self, concept: str, lang: Language) -> str:
        return (
            self.definitions.get((concept, lang))
            or self.definitions.get((concept, "en"))
            or concept
        )

    def find_concept(self, texts: list[str]) -> str | None:
        for text in texts:
            if not text:
                continue
            n = _norm(text)
            for concept in self.concepts:
                if _norm(concept) in n:
                    return concept
            for kw, concept in _KEYWORD_FALLBACK.items():
                if kw in n and concept in self.domain_of:
                    return concept
        return None

    def record(self, concept: str, task: str, lang: Language, level: str) -> dict | None:
        recs = self.by_key.get((concept, task, lang), [])
        if not recs:
            return None
        dataset_level = _LEVEL_TO_DATASET.get(level, level)
        same_level = [r for r in recs if r["learner_level"] == dataset_level]
        return (same_level or recs)[0]

    def related_concepts(self, concept: str) -> list[str]:
        domain = self.domain_of.get(concept)
        return sorted(c for c, d in self.domain_of.items() if d == domain and c != concept)


@lru_cache
def get_knowledge_base() -> KnowledgeBase:
    path = get_settings().dataset_path
    records: list[dict] = []
    try:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                r = json.loads(line)
                if r.get("split") == "train":
                    records.append(r)
    except FileNotFoundError:
        log.warning("Mock dataset not found at %s; mock answers will be generic.", path)
    return KnowledgeBase(records)


# ---------------------------------------------------------------------------
# Formatting helpers
# ---------------------------------------------------------------------------

_LIST_LINE = re.compile(r"^(\s*[-*]\s|\s*\d+[.)]\s)")
_LABEL_LINE = re.compile(r"^([^:\n*]{2,40}):\s+(.*)$")
# "Q1. question? A: answer"  /  "प्रश्न 1: question? उत्तर: answer"
_QA_LINE = re.compile(r"^(Q\d+\.|प्रश्न \d+:)\s*(.+?)\s+(A:|उत्तर:)\s*(.+)$")


def to_markdown(text: str) -> str:
    """Turn the dataset's line-oriented responses into readable Markdown."""
    out: list[str] = []
    prev_list = False
    for raw in text.splitlines():
        line = raw.rstrip()
        if not line.strip():
            continue
        is_list = bool(_LIST_LINE.match(line))
        qa = _QA_LINE.match(line)
        if qa:
            line = f"**{qa.group(1)}** {qa.group(2)}  \n*{qa.group(3)}* {qa.group(4)}"
        elif not is_list:
            m = _LABEL_LINE.match(line)
            if m:
                line = f"**{m.group(1)}:** {m.group(2)}"
            elif line.endswith(":"):
                line = f"**{line}**"
        sep = "\n" if (is_list and prev_list) else "\n\n"
        out.append(line if not out else sep + line)
        prev_list = is_list
    return "".join(out)


def _mask_subject(definition: str) -> str:
    """'Reverberation is persistent ...' -> 'It is persistent ...' for quiz options."""
    m = re.match(
        r"^(.{2,60}?)\s+(is|are|means|describes|refers to|compares|captures|transforms|provides|helps)\b(.*)$",
        definition,
    )
    if not m:
        return definition
    return f"It {m.group(2)}{m.group(3)}"


# ---------------------------------------------------------------------------
# Templates used when the dataset lacks a matching record
# ---------------------------------------------------------------------------

_T = {
    "en": {
        "concept_explanation": "Learning objective: understand {c} at a {lvl} level.\nConcept: {d}\nKey point: separate what is directly observed from assumptions about cause.\nKnowledge check: In one sentence, explain {c} in your own words.",
        "technician_explanation": "Technician-level overview: {d}\nTraining focus:\n1. Identify the measured or observed quantity.\n2. Record environmental or system context.\n3. State uncertainty or limitations.\n4. Use only approved procedures for real equipment.",
        "beginner_explanation": "Simple explanation: {d}\nEveryday analogy: Think of it like listening to a friend in a busy room: the message and the surroundings both affect what you understand.\nRemember: start with the observation, then consider context.",
        "key_points": "Five key points about {c}:\n1. {d}\n2. Record the source and time of an observation.\n3. Distinguish measurement from interpretation.\n4. Preserve uncertainty when evidence is incomplete.\n5. Escalate to approved guidance for equipment-specific action.",
        "quiz_generation": "Knowledge check on {c}:\nQ1. What is the main idea behind {c}? A: {d}\nQ2. Should a single uncertain observation always be treated as final? A: No; context and uncertainty should be considered.\nQ3. Where should equipment-specific action come from? A: Approved procedures and authorized training material.",
        "misconception_correction": "Common misconception: a technical observation always has one obvious interpretation.\nCorrection: {d} Measurements must be read with context and uncertainty.",
        "learning_path": "4-step learning path for {c}:\n1. Learn the definition: {d}\n2. Identify the observation or measurement involved.\n3. Study common contextual factors and limitations.\n4. Complete a short knowledge check using only generic, non-operational examples.",
    },
    "hi": {
        "concept_explanation": "सीखने का उद्देश्य: {c} की {lvl} स्तर की अवधारणा समझना।\nअवधारणा: {d}\nमुख्य बात: प्रत्यक्ष अवलोकन और कारण के अनुमान को अलग रखें।\nज्ञान-जाँच: {c} को अपने शब्दों में एक वाक्य में समझाइए।",
        "technician_explanation": "तकनीशियन-स्तर अवलोकन: {d}\nप्रशिक्षण फोकस:\n1. मापी या देखी गई मात्रा पहचानें।\n2. पर्यावरण या प्रणाली का संदर्भ दर्ज करें।\n3. अनिश्चितता या सीमाएँ बताइए।\n4. वास्तविक उपकरण के लिए केवल अनुमोदित प्रक्रिया अपनाएँ।",
        "beginner_explanation": "सरल व्याख्या: {d}\nरोज़मर्रा का उदाहरण: भीड़ वाले कमरे में किसी मित्र की बात सुनने जैसा सोचें: संदेश और आसपास का माहौल दोनों समझ को प्रभावित करते हैं।\nयाद रखें: पहले अवलोकन, फिर संदर्भ।",
        "key_points": "{c} के पाँच मुख्य बिंदु:\n1. {d}\n2. अवलोकन का स्रोत और समय दर्ज करें।\n3. माप और व्याख्या में अंतर रखें।\n4. अधूरे प्रमाण पर अनिश्चितता बनाए रखें।\n5. उपकरण-विशिष्ट कार्रवाई के लिए अनुमोदित मार्गदर्शन लें।",
        "quiz_generation": "{c} पर ज्ञान-जाँच:\nप्रश्न 1: {c} का मुख्य विचार क्या है? उत्तर: {d}\nप्रश्न 2: क्या एक अनिश्चित अवलोकन को हमेशा अंतिम मानना चाहिए? उत्तर: नहीं; संदर्भ और अनिश्चितता देखनी चाहिए।\nप्रश्न 3: वास्तविक उपकरण की विशिष्ट कार्रवाई कहाँ से लेनी चाहिए? उत्तर: अनुमोदित प्रक्रिया और अधिकृत प्रशिक्षण सामग्री से।",
        "misconception_correction": "सामान्य गलतफहमी: तकनीकी अवलोकन का हमेशा केवल एक स्पष्ट अर्थ होता है।\nसुधार: {d} माप को संदर्भ और अनिश्चितता के साथ समझना चाहिए।",
        "learning_path": "{c} के लिए 4-चरण सीखने का मार्ग:\n1. परिभाषा सीखें: {d}\n2. संबंधित अवलोकन या माप पहचानें।\n3. सामान्य संदर्भ कारक और सीमाएँ समझें।\n4. केवल सामान्य, गैर-संचालनात्मक उदाहरणों से छोटी ज्ञान-जाँच करें।",
    },
}

_TXT = {
    "en": {
        "lesson_flow": "Suggested lesson flow",
        "quiz_q": "Which statement best describes {c}?",
        "quiz_expl": "Correct: {d}",
        "your_answer": "Your answer",
        "correct_idea": "Correct idea",
        "try_again": "Try again: restate {c} in your own words, keeping what is observed separate from what is assumed.",
        "no_topic": (
            "**Mock mode — topic not found in the synthetic training corpus.**\n\n"
            "This demo answers questions about generic technical-training concepts. Try one of these:\n\n{examples}"
        ),
        "base_generic": "{d}\n\nThis is a general concept used in many technical fields. Further detail depends on context.",
        "level": {"beginner": "beginner", "technician": "technician", "instructor": "instructor"},
    },
    "hi": {
        "lesson_flow": "सुझाया गया पाठ क्रम",
        "quiz_q": "{c} का सबसे सही वर्णन कौन-सा कथन करता है?",
        "quiz_expl": "सही उत्तर: {d}",
        "your_answer": "आपका उत्तर",
        "correct_idea": "सही विचार",
        "try_again": "फिर से प्रयास करें: {c} को अपने शब्दों में बताइए, और अवलोकन को अनुमान से अलग रखें।",
        "no_topic": (
            "**मॉक मोड — यह विषय कृत्रिम प्रशिक्षण डेटा में नहीं मिला।**\n\n"
            "यह डेमो सामान्य तकनीकी-प्रशिक्षण अवधारणाओं पर उत्तर देता है। इनमें से कोई आज़माएँ:\n\n{examples}"
        ),
        "base_generic": "{d}\n\nयह कई तकनीकी क्षेत्रों में उपयोग होने वाली एक सामान्य अवधारणा है। अधिक विवरण संदर्भ पर निर्भर करता है।",
        "level": {"beginner": "शुरुआती", "technician": "तकनीशियन", "instructor": "प्रशिक्षक"},
    },
}

_EXAMPLE_TOPICS = [
    "sound propagation",
    "signal-to-noise ratio",
    "acoustic reflection",
    "preventive maintenance",
    "route planning basics",
    "phishing awareness",
]


class MockModelProvider:
    def __init__(self, model_id: ModelId):
        self.model_id: ModelId = model_id
        self.kb = get_knowledge_base()

    async def generate(self, gen: GenerationRequest) -> GenerationResult:
        req = gen.request
        lang: Language = req.language
        history_texts = [m.content for m in reversed(req.history) if m.role == "user"]
        concept = self.kb.find_concept([req.message, req.quiz_question or "", *history_texts])
        if concept is None:
            examples = "\n".join(f"- *{t}*" for t in _EXAMPLE_TOPICS)
            return GenerationResult(answer=_TXT[lang]["no_topic"].format(examples=examples), mock=True)

        if self.model_id == "base_indus":
            return self._base_answer(req, concept)
        return self._dslm_answer(req, concept)

    # A plain, unstructured answer so "Compare" mode has something to contrast.
    def _base_answer(self, req: ChatRequest, concept: str) -> GenerationResult:
        d = self.kb.definition(concept, req.language)
        return GenerationResult(answer=_TXT[req.language]["base_generic"].format(d=d), mock=True)

    def _task_text(self, concept: str, task: str, req: ChatRequest) -> str:
        rec = self.kb.record(concept, task, req.language, req.learner_level)
        if rec:
            return rec["response"]
        lvl = _TXT[req.language]["level"][req.learner_level]
        return _T[req.language][task].format(c=concept, d=self.kb.definition(concept, req.language), lvl=lvl)

    def _dslm_answer(self, req: ChatRequest, concept: str) -> GenerationResult:
        t = _TXT[req.language]
        action = req.action

        if action == "explain_concept":
            if req.learner_level == "technician":
                return self._md(self._task_text(concept, "technician_explanation", req))
            body = self._task_text(concept, "concept_explanation", req)
            if req.learner_level == "instructor":
                path = self._task_text(concept, "learning_path", req)
                return self._md(body, f"### {t['lesson_flow']}\n\n" + to_markdown(path))
            return self._md(body)

        if action == "explain_simpler":
            return self._md(self._task_text(concept, "beginner_explanation", req))

        if action == "key_points":
            return self._md(self._task_text(concept, "key_points", req))

        if action == "quiz_me":
            text = self._task_text(concept, "quiz_generation", req)
            return GenerationResult(answer=to_markdown(text), quiz=self._quiz(concept, req), mock=True)

        # explain_wrong_answer
        parts: list[str] = []
        if req.learner_answer:
            parts.append(f"**{t['your_answer']}:** “{req.learner_answer.strip()}”")
        parts.append(to_markdown(self._task_text(concept, "misconception_correction", req)))
        definition = self.kb.definition(concept, req.language)
        if _first_sentence(definition) not in parts[-1]:
            parts.append(f"**{t['correct_idea']}:** {definition}")
        parts.append(f"_{t['try_again'].format(c=concept)}_")
        return GenerationResult(answer="\n\n".join(parts), mock=True)

    @staticmethod
    def _md(*sections: str) -> GenerationResult:
        return GenerationResult(
            answer="\n\n".join(to_markdown(s) if not s.startswith("###") else s for s in sections),
            mock=True,
        )

    def _quiz(self, concept: str, req: ChatRequest) -> Quiz:
        lang = req.language
        correct = _first_sentence(self.kb.definition(concept, lang))
        related = self.kb.related_concepts(concept) or [c for c in self.kb.concepts if c != concept]
        seed = _stable_int(concept, lang)
        distractors: list[str] = []
        for cand in sorted(related, key=lambda c: _stable_int(c, str(seed))):
            text = _first_sentence(self.kb.definition(cand, lang))
            if text != correct and text not in distractors and text != cand:
                distractors.append(text)
            if len(distractors) == 3:
                break
        options = [correct, *distractors]
        if lang == "en":
            options = [_mask_subject(o) for o in options]
        # Deterministic rotation so the correct answer is not always first.
        shift = seed % len(options)
        options = options[shift:] + options[:shift]
        correct_text = _mask_subject(correct) if lang == "en" else correct
        return Quiz(
            question=_TXT[lang]["quiz_q"].format(c=concept),
            options=options,
            correct_index=options.index(correct_text),
            explanation=_TXT[lang]["quiz_expl"].format(d=self.kb.definition(concept, lang)),
        )
