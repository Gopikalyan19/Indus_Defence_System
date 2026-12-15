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
    for action in ["explain_concept", "explain_simpler", "key_points", "quiz_me", "explain_wrong_answer", "check_answer"]:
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


def test_check_answer_mock_uses_app_verdict():
    for correct in (True, False):
        body = chat(action="check_answer", learner_answer="B) It varies", answer_correct=correct).json()
        assert body["status"] == "completed"
        assert body["answer_correct"] is correct


# --- Prompt format sent to the live DSLM (it only sees user/assistant turns) ---

HINDI_HISTORY = [
    {"role": "user", "content": "बैंडविड्थ समझाइए"},
    {"role": "assistant", "content": "प्रशिक्षण मॉड्यूल\nबैंडविड्थ किसी लिंक की वहन क्षमता है।"},
]
QUIZ_HISTORY = [
    {"role": "user", "content": "bandwidth"},
    {
        "role": "assistant",
        "content": "KNOWLEDGE CHECK: bandwidth\nQuestion: What does higher bandwidth allow?\nA) A longer cable.\n"
        "B) Perfect security.\nC) More information per second.\nD) A louder signal.\n\nReply with A, B, C or D.",
    },
]


def messages_for(**overrides):
    from app.schemas.chat import ChatRequest
    from app.services.chat_service import build_messages

    return build_messages(ChatRequest(**{**BASE, **overrides}))


def test_user_turn_carries_trained_tag():
    msgs = messages_for(language="hi", learner_level="technician", message="What is Ohm's law?")
    assert msgs[-1]["role"] == "user"
    assert msgs[-1]["content"] == "[Level: Technician] [Language: Hindi] [Action: Explain Concept]\nWhat is Ohm's law?"


def test_new_question_drops_history_in_other_language():
    msgs = messages_for(language="en", history=HINDI_HISTORY)
    assert [m["role"] for m in msgs] == ["system", "user"]
    assert "[Language: English]" in msgs[-1]["content"]


def test_simpler_keeps_context_in_same_language_only():
    same = messages_for(action="explain_simpler", language="hi", history=HINDI_HISTORY)
    assert [m["role"] for m in same] == ["system", "user", "assistant", "user"]
    assert same[-1]["content"].endswith("इसे और आसान बनाइए।")
    switched = messages_for(action="explain_simpler", language="en", history=HINDI_HISTORY, message="bandwidth")
    assert [m["role"] for m in switched] == ["system", "user"]
    assert switched[-1]["content"].endswith('Explain "bandwidth" in simpler words.')


def test_check_answer_sends_quiz_and_letter():
    msgs = messages_for(action="check_answer", learner_answer="D) A louder signal.", history=QUIZ_HISTORY)
    assert msgs[-2]["content"].startswith("KNOWLEDGE CHECK")
    assert msgs[-1]["content"] == "[Level: Beginner] [Language: English] [Action: Check Answer]\nMy answer is D."
    known = messages_for(action="check_answer", learner_answer="D) x", history=QUIZ_HISTORY, answer_correct=False)
    assert known[-1]["content"].endswith("App check: this answer is not correct.")


def test_parse_quiz_and_result():
    from app.services.formatting import parse_quiz, parse_result

    quiz, rest = parse_quiz(QUIZ_HISTORY[1]["content"])
    assert quiz is not None
    assert quiz.question == "What does higher bandwidth allow?"
    assert quiz.options[2] == "More information per second."
    assert quiz.correct_index is None
    assert "Question:" not in rest and rest.startswith("KNOWLEDGE CHECK")

    keyed, _ = parse_quiz(QUIZ_HISTORY[1]["content"] + "\nInstructor key: C")
    assert keyed is not None and keyed.correct_index == 2
    assert parse_quiz("No quiz here")[0] is None

    assert parse_result("ANSWER FEEDBACK\nResult: Not correct. A common mix-up.") is False
    assert parse_result("ANSWER FEEDBACK\nResult: Correct.") is True
    assert parse_result("उत्तर प्रतिक्रिया\nपरिणाम: सही नहीं, पर सीखना उपयोगी है।") is False
    assert parse_result("उत्तर प्रतिक्रिया\nपरिणाम: सही। अच्छा तर्क।") is True
