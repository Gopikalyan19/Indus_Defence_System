import json

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services import chat_service, offline_cache
from app.services.model_service import ModelError

client = TestClient(app)

SONAR = "Explain how active and passive sonar detect objects underwater."
SAVED_ANSWER = "TRAINING MODULE\n\nSonar sends pulses of sound and listens for echoes."
SAVED_KEY_POINTS = "KEY POINTS\n\n1. Active sonar sends a pulse.\n2. Passive sonar only listens."
SAVED_QUIZ = {"question": "What does active sonar send?", "options": ["A pulse of sound", "Light"], "correct_index": 0, "explanation": ""}
SAVED_PICK = "Correct. Active sonar sends a pulse of sound."


def _request(message, language="en", action="explain_concept", **extra):
    return {
        "conversation_id": "conv_saved",
        "message": message,
        "language": language,
        "learner_level": "beginner",
        "action": action,
        "model": "dslm",
        **extra,
    }


def _saved(request, answer, **response):
    return {
        "requested_at": "2026-10-28T10:00:01+00:00",
        "http_status": 200,
        "chip_label": "How sonar works",
        "request": request,
        "response": {"answer": answer, "status": "completed", "mock": False, "quiz": None, "history_text": "raw", **response},
    }


@pytest.fixture
def offline_model(tmp_path, monkeypatch):
    """The live model fails with the given code, and the cache holds a question, two follow-ups and a quiz pick."""
    cache_file = tmp_path / "outputs.json"
    cache_file.write_text(json.dumps({
        "captured_at": "2026-10-28T10:00:00+00:00",
        "results": [
            _saved(_request(SONAR), SAVED_ANSWER),
            _saved(_request(SONAR, action="key_points"), SAVED_KEY_POINTS),
            _saved(_request(SONAR, action="quiz_me"), "Here is a question.", quiz=SAVED_QUIZ),
            _saved(_request("A) A pulse of sound", action="check_answer", learner_answer="A) A pulse of sound",
                            quiz_question=SAVED_QUIZ["question"]), SAVED_PICK, answer_correct=True),
            _saved(_request("Explain how sonar works.", action="explain_simpler"), "stale copy", cached=True),
        ],
    }), encoding="utf-8")
    settings = get_settings().model_copy(update={"offline_cache_path": cache_file, "offline_cache_enabled": True})
    monkeypatch.setattr(offline_cache, "get_settings", lambda: settings)

    failure = {"code": "model_unreachable"}

    class OfflineProvider:
        async def generate(self, gen):
            raise ModelError(failure["code"], "The model service could not be reached.", 502)

    monkeypatch.setattr(chat_service, "get_provider", lambda model_id: OfflineProvider())
    return failure


def chat(**request):
    return client.post("/api/v1/chat", json=request)


def test_offline_answer_comes_from_cache(offline_model):
    r = chat(**_request("  explain how ACTIVE and passive sonar detect objects underwater  "))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["answer"] == SAVED_ANSWER
    assert body["cached"] is True
    assert body["cached_at"] == "2026-10-28T10:00:01+00:00"
    assert body["status"] == "completed"
    assert body["conversation_id"] == "conv_saved"


def test_offline_without_saved_answer_still_fails(offline_model):
    r = chat(**_request("Explain the Doppler effect."))
    assert r.status_code == 502
    assert r.json()["error"]["code"] == "model_unreachable"


def test_offline_matches_reworded_questions(offline_model):
    for question in ["How does sonar work?", "How sonar works", "what is sonar", "how do active and passive sonar detect objects"]:
        r = chat(**_request(question))
        assert r.status_code == 200, question
        assert r.json()["answer"] == SAVED_ANSWER
        assert r.json()["cached_prompt"] == SONAR


def test_follow_up_gets_the_answer_saved_for_that_action(offline_model):
    key_points = chat(**_request("How does sonar work?", action="key_points")).json()
    assert key_points["answer"] == SAVED_KEY_POINTS
    quiz = chat(**_request(SONAR, action="quiz_me")).json()
    assert quiz["quiz"] == SAVED_QUIZ
    assert quiz["answer"] != SAVED_ANSWER


def test_follow_up_with_nothing_saved_does_not_reuse_another_answer(offline_model):
    # Explain Simpler only has a stale cached copy saved, which must never be served; Explain Wrong Answers has nothing.
    assert chat(**_request(SONAR, action="explain_simpler")).status_code == 502
    assert chat(**_request(SONAR, action="explain_wrong_answer", learner_answer="It uses light")).status_code == 502


def test_quiz_pick_matches_the_exact_option(offline_model):
    pick = chat(**_request("A) A pulse of sound", action="check_answer", learner_answer="A) A pulse of sound",
                           quiz_question=SAVED_QUIZ["question"], answer_correct=True)).json()
    assert pick["answer"] == SAVED_PICK
    assert pick["answer_correct"] is True
    other = chat(**_request("B) Light", action="check_answer", learner_answer="B) Light", quiz_question=SAVED_QUIZ["question"]))
    assert other.status_code == 502


def test_other_language_may_stand_in(offline_model):
    assert chat(**_request(SONAR, language="hi")).json()["cached"] is True


def test_offline_does_not_invent_answers_for_unrelated_questions(offline_model):
    for question in ["What is a thermocline?", "how to cook rice", "sonar maintenance logs schedule"]:
        assert chat(**_request(question)).status_code == 502, question


def test_auth_failure_is_not_answered_from_cache(offline_model):
    offline_model["code"] = "model_auth_failed"
    r = chat(**_request(SONAR))
    assert r.status_code == 502
    assert r.json()["error"]["code"] == "model_auth_failed"
