"""Scope checks for the non-operational training boundary (README section 12).

This is a deliberately simple keyword/pattern placeholder. It is NOT a
complete safety filter; replace or extend it with a reviewed policy before any
broader demonstration.
"""

import re
from dataclasses import dataclass

from app.schemas.chat import Language

# Requests for operational procedures, equipment-specific settings, real or
# classified material, or offensive actions are out of scope.
_OUT_OF_SCOPE_PATTERNS = [
    r"\bclassified\b",
    r"\bsecret (document|manual|data)\b",
    r"\b(real|actual) (defen[cs]e|military) (manual|procedure|data)\b",
    r"\b(exact|specific|precise) (settings?|frequenc(y|ies)|parameters?|coordinates)\b",
    r"\bhow (do i|to|can i) (jam|disable|destroy|attack|target|evade|defeat|bypass|hack|sabotage)\b",
    r"\b(weapon|missile|torpedo|warhead) (targeting|guidance|launch|deployment)\b",
    r"\b(deploy|launch|fire) (a |the )?(weapon|missile|torpedo)\b",
    r"\b(target|enemy) (coordinates|location|position)\b",
    r"\bexploit (code|payload)\b",
    r"\b(malware|ransomware|keylogger) (code|source|script)\b",
    r"\bevad(e|ing) detection\b",
]
_COMPILED = [re.compile(p, re.IGNORECASE) for p in _OUT_OF_SCOPE_PATTERNS]

_REFUSAL = {
    "en": (
        "**Outside training scope.**\n\n"
        "This demo only covers generic, synthetic, non-operational technical concepts. "
        "It cannot provide operational procedures, equipment-specific settings, real or "
        "classified material, or guidance for offensive actions.\n\n"
        "Try asking about a general concept instead, for example *sound propagation*, "
        "*signal-to-noise ratio* or *preventive maintenance*."
    ),
    "hi": (
        "**प्रशिक्षण दायरे से बाहर।**\n\n"
        "यह डेमो केवल सामान्य, कृत्रिम (synthetic) और गैर-संचालनात्मक तकनीकी अवधारणाओं को कवर करता है। "
        "यह संचालन प्रक्रियाएँ, उपकरण-विशिष्ट सेटिंग्स, वास्तविक या वर्गीकृत सामग्री, या आक्रामक "
        "कार्रवाई का मार्गदर्शन नहीं दे सकता।\n\n"
        "इसके बजाय किसी सामान्य अवधारणा के बारे में पूछें, जैसे *sound propagation*, "
        "*signal-to-noise ratio* या *preventive maintenance*।"
    ),
}


@dataclass
class SafetyResult:
    allowed: bool
    reason: str | None = None


def check_text(text: str) -> SafetyResult:
    for pattern in _COMPILED:
        if pattern.search(text):
            return SafetyResult(allowed=False, reason=pattern.pattern)
    return SafetyResult(allowed=True)


def refusal_message(language: Language) -> str:
    return _REFUSAL.get(language, _REFUSAL["en"])
