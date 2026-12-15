"""Post-processing of answers: Markdown for display, and the DSLM's trained quiz / answer-feedback formats."""

from __future__ import annotations

import re

from app.schemas.chat import Quiz

_LIST_LINE = re.compile(r"^(\s*[-*]\s|\s*\d+[.)]\s)")
_LABEL_LINE = re.compile(r"^([^:\n*]{2,40}):\s+(.*)$")
# "Q1. question? A: answer"  /  "प्रश्न 1: question? उत्तर: answer"
_QA_LINE = re.compile(r"^(Q\d+\.|प्रश्न \d+:)\s*(.+?)\s+(A:|उत्तर:)\s*(.+)$")

# Trained KNOWLEDGE CHECK format: "Question: ...", "A) ..." to "D) ...", and for instructors "Instructor key: C".
_QUESTION = re.compile(r"^(?:Question|प्रश्न)\s*:\s*(.+)$")
_OPTION = re.compile(r"^([A-D])\)\s*(.+)$")
_KEY = re.compile(r"^(?:Instructor key|प्रशिक्षक कुंजी)\s*:\s*([A-D])\b")
# Trained ANSWER FEEDBACK format: "Result: Correct." / "Result: Not correct." / "परिणाम: सही नहीं ..."
_RESULT = re.compile(r"^(?:Result|परिणाम)\s*:\s*(.+)$")


def to_markdown(text: str) -> str:
    """Turn line-oriented answers (dataset records, DSLM output) into readable Markdown."""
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


def parse_quiz(text: str) -> tuple[Quiz | None, str]:
    """Split a KNOWLEDGE CHECK answer into a Quiz and the remaining text (heading, reply hint).

    Returns (None, text) unchanged unless exactly options A-D and a question are found. The correct
    option is known only when the model printed an instructor key; otherwise the model judges the
    learner's pick in the follow-up Check Answer turn, as in training.
    """
    question: str | None = None
    options: dict[str, str] = {}
    key: str | None = None
    rest: list[str] = []
    for line in text.splitlines():
        s = line.strip()
        if question is None and (m := _QUESTION.match(s)):
            question = m.group(1).strip()
        elif (m := _OPTION.match(s)) and m.group(1) not in options:
            options[m.group(1)] = m.group(2).strip()
        elif m := _KEY.match(s):
            key = m.group(1)
        else:
            rest.append(line)
    if not question or list(options) != ["A", "B", "C", "D"]:
        return None, text
    letters = list(options)
    quiz = Quiz(
        question=question,
        options=list(options.values()),
        correct_index=letters.index(key) if key else None,
    )
    return quiz, "\n".join(rest).strip()


def parse_result(text: str) -> bool | None:
    """Whether an ANSWER FEEDBACK says the learner was correct; None if there is no result line."""
    for line in text.splitlines():
        if m := _RESULT.match(line.strip()):
            verdict = m.group(1).lower()
            if verdict.startswith("not") or "नहीं" in verdict or "incorrect" in verdict:
                return False
            if verdict.startswith("correct") or verdict.startswith("सही"):
                return True
            return None
    return None
