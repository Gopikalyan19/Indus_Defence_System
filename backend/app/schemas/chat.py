"""Request/response schemas for the chat API (README section 7)."""

from typing import Literal

from pydantic import BaseModel, Field

Language = Literal["en", "hi"]
LearnerLevel = Literal["beginner", "technician", "instructor"]
TrainingAction = Literal[
    "explain_concept",
    "explain_simpler",
    "key_points",
    "quiz_me",
    "explain_wrong_answer",
]
ModelId = Literal["base_indus", "dslm"]


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=8000)


class ChatRequest(BaseModel):
    conversation_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_\-]+$")
    message: str = Field(min_length=1, max_length=4000)
    language: Language = "en"
    ui_language: Language = "en"
    learner_level: LearnerLevel = "beginner"
    action: TrainingAction = "explain_concept"
    model: ModelId = "dslm"
    history: list[HistoryMessage] = Field(default_factory=list, max_length=20)
    # Used by explain_wrong_answer: the learner's submitted answer and,
    # optionally, the quiz question it responded to.
    learner_answer: str | None = Field(default=None, max_length=1000)
    quiz_question: str | None = Field(default=None, max_length=1000)


class Quiz(BaseModel):
    question: str
    options: list[str]
    correct_index: int
    explanation: str


class ChatResponse(BaseModel):
    conversation_id: str
    message_id: str
    answer: str
    language: Language
    model: ModelId
    action: TrainingAction
    status: Literal["completed", "refused"]
    mock: bool = False
    quiz: Quiz | None = None
    latency_ms: int = 0


class ModelInfo(BaseModel):
    id: ModelId
    label: str
    configured: bool
    mode: Literal["live", "mock", "unavailable"]


class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody
