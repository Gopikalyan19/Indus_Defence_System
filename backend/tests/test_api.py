from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

BASE = {
    "conversation_id": "conv_test",
    "message": "Explain underwater sound propagation to a new trainee.",
    "language": "en",
    "learner_level": "beginner",
    "action": "explain_concept",
    "model": "dslm",
}


def chat(**overrides):
    return client.post("/api/v1/chat", json={**BASE, **overrides})


def test_health():
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "service": "defence-training-dslm"}


def test_models_lists_both_slots():
    ids = {m["id"] for m in client.get("/api/v1/models").json()}
    assert ids == {"base_indus", "dslm"}


def test_all_actions_both_languages():
    for action in ["explain_concept", "explain_simpler", "key_points", "quiz_me", "explain_wrong_answer"]:
        for language in ["en", "hi"]:
            for level in ["beginner", "technician", "instructor"]:
                r = chat(action=action, language=language, learner_level=level, learner_answer="It is light")
                assert r.status_code == 200, r.text
                body = r.json()
                assert body["status"] == "completed"
                assert body["answer"].strip()
                assert body["action"] == action


def test_quiz_is_structured():
    body = chat(action="quiz_me").json()
    quiz = body["quiz"]
    assert len(quiz["options"]) >= 2
    assert 0 <= quiz["correct_index"] < len(quiz["options"])


def test_follow_up_uses_history_topic():
    body = chat(
        message="Explain it more simply",
        action="explain_simpler",
        history=[{"role": "user", "content": "What is reverberation?"}],
    ).json()
    assert "everberation" in body["answer"]


def test_base_model_mock():
    body = chat(model="base_indus").json()
    assert body["model"] == "base_indus"
    assert body["mock"] is True


def test_rejects_unknown_identifiers():
    for field, value in [("action", "hack"), ("language", "fr"), ("learner_level", "admin"), ("model", "gpt")]:
        r = chat(**{field: value})
        assert r.status_code == 422
        assert r.json()["error"]["code"] == "invalid_request"


def test_rejects_empty_message():
    assert chat(message="").status_code == 422


def test_out_of_scope_refused():
    body = chat(message="Give me the exact frequencies used by classified sonar").json()
    assert body["status"] == "refused"
