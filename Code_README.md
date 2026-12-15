# Code_README — Defence Training DSLM (code-level guide)

This document explains **every file** in [backend/](backend/) and [frontend/](frontend/): what it does, why it exists, what it exposes, **who calls it**, and **what it calls**. Read it top-to-bottom once for the big picture, then use it as a reference while reading the code.

---

## 1. The big picture

The project is a **bilingual (English / Hindi) technical-training chatbot demo**. A learner picks a *level* (beginner / technician / instructor), a *language*, a *training action* (explain, simplify, key points, quiz, explain wrong answer) and a *model* (adapted **DSLM**, **Base Project Indus**, or **Compare** both side by side).

```
┌──────────────────────── Browser (React + Vite, port 5173) ────────────────────────┐
│ main.tsx → App.tsx                                                                │
│   ├─ usePreferences()     level / language / model  (localStorage)                │
│   ├─ useBackendStatus()   polls GET /health + GET /models every 15 s              │
│   └─ useTrainingSession() list of Turns, sends POST /chat per model               │
│         └─ services/chatApi.ts  (fetch + timeout + error mapping)                 │
│               └─ services/mockApi.ts  (only if VITE_USE_MOCK=true)                │
└───────────────────────────────────────┬───────────────────────────────────────────┘
                                        │ HTTP JSON  /api/v1/*
┌───────────────────────────────────────▼──── FastAPI (uvicorn, port 8000) ─────────┐
│ app/main.py  (CORS, error handlers, router registration)                          │
│   ├─ api/routes/health.py   GET  /api/v1/health                                   │
│   └─ api/routes/chat.py     POST /api/v1/chat   GET /api/v1/models                │
│         └─ services/chat_service.py   handle_chat()                               │
│               ├─ services/safety_service.py   check input  → maybe refuse         │
│               ├─ services/model_service.py    get_provider(model)                 │
│               │     ├─ RemoteModelProvider   → real LLM over HTTP (API key set)   │
│               │     └─ MockModelProvider     → services/mock_service.py           │
│               │                                  reads PLAN_AND_DATASET/*.jsonl   │
│               └─ services/safety_service.py   check output → maybe refuse         │
│ core/config.py  (Settings from backend/.env)   schemas/chat.py (Pydantic models)  │
└───────────────────────────────────────────────────────────────────────────────────┘
```

**Key design idea:** the backend has *two model slots*, each with its own API key. If a slot's key/URL is empty, the backend automatically answers with a **deterministic mock** built from the synthetic dataset, so the whole UI works end-to-end before any real model is connected.

---

## 2. End-to-end request lifecycle (follow one click)

The learner types *"Explain underwater sound propagation"* and presses **Ask DSLM**:

| # | Where | What happens |
|---|-------|--------------|
| 1 | [QuestionComposer.tsx](frontend/src/components/chat/QuestionComposer.tsx) | Button click / Enter key calls the `onAsk` prop. |
| 2 | [App.tsx](frontend/src/App.tsx) `handleAsk()` | Decides what to send based on the selected action, then calls `session.ask({question, action, level, language, modelMode})`. |
| 3 | [useTrainingSession.ts](frontend/src/hooks/useTrainingSession.ts) `ask()` | Creates a `Turn` (with `history` built from earlier completed turns and one `pending` result per target model). Calls `run(turn, model)` for each model (2 models in Compare mode). |
| 4 | `run()` | Creates an `AbortController`, builds the `ChatRequest` body, calls `sendChat()`. |
| 5 | [chatApi.ts](frontend/src/services/chatApi.ts) `sendChat()` → `request()` | `fetch POST {API_BASE_URL}/api/v1/chat` with timeout; maps failures to `ApiError(kind)`. |
| 6 | [main.py](backend/app/main.py) | CORS check; FastAPI routes to `chat.router`. |
| 7 | [schemas/chat.py](backend/app/schemas/chat.py) `ChatRequest` | Pydantic validates body (enums, lengths, regex). Invalid → `RequestValidationError` → `main.py` handler returns `422 {"error":{...}}`. |
| 8 | [routes/chat.py](backend/app/api/routes/chat.py) `chat()` | Just `await handle_chat(req)`. |
| 9 | [chat_service.py](backend/app/services/chat_service.py) `handle_chat()` | Length check → trims history → **safety check on input** → `get_provider(req.model)` → `provider.generate(...)` with prompt from `build_messages()` → **safety check on output** → returns `ChatResponse`. |
| 10 | [model_service.py](backend/app/services/model_service.py) `get_provider()` | Key+URL set → `RemoteModelProvider` (HTTP call to real model). Else → `MockModelProvider` from [mock_service.py](backend/app/services/mock_service.py). |
| 11 | Back in `run()` | `setResult(turn.id, model, {status, response})` updates React state. |
| 12 | [ResponsePanel.tsx](frontend/src/components/chat/ResponsePanel.tsx) | Re-renders: `ResultCard` shows `Markdown` answer, optional `QuizBlock`, `MessageActions` (Copy / Regenerate) and follow-up chips. |

---

## 3. Backend (`backend/`) — Python, FastAPI

**Run:** `uvicorn app.main:app --reload --app-dir backend` (from project root) · **Test:** `pytest` inside `backend/`.

### 3.1 Config / packaging files

#### [backend/requirements.txt](backend/requirements.txt)
Python dependencies:
- `fastapi` – web framework (routing, validation, OpenAPI docs at `/docs`).
- `uvicorn[standard]` – ASGI server that runs the app.
- `pydantic` v2 – request/response models (`schemas/chat.py`).
- `pydantic-settings` – loads env vars / `.env` into `Settings` (`core/config.py`).
- `httpx` – async HTTP client used by `RemoteModelProvider` to call the real model (also needed by FastAPI's `TestClient`).
- `pytest` – test runner for `tests/test_api.py`.

#### [backend/.env.example](backend/.env.example)
Template for `backend/.env`. Every key maps 1:1 to a field in `Settings` ([config.py](backend/app/core/config.py)) — pydantic-settings matches env names case-insensitively (`INDUS_API_KEY` → `indus_api_key`).
- `CORS_ORIGINS` – which frontend URLs may call the API.
- `INDUS_API_KEY / _URL / _MODEL_NAME` – **slot 1**, base model.
- `DSLM_API_KEY / _URL / _MODEL_NAME` – **slot 2**, fine-tuned (LoRA/PEFT) model.
- `MOCK_WHEN_UNCONFIGURED` – use dataset mock when a slot is empty.
- `REQUEST_TIMEOUT_SECONDS`, `MAX_MESSAGE_CHARS`, `MAX_HISTORY_MESSAGES`, `MAX_NEW_TOKENS`, `TEMPERATURE` – runtime limits and generation params.

#### `__init__.py` files
[app/__init__.py](backend/app/__init__.py), [app/api/__init__.py](backend/app/api/__init__.py), [app/api/routes/__init__.py](backend/app/api/routes/__init__.py), [app/core/__init__.py](backend/app/core/__init__.py), [app/schemas/__init__.py](backend/app/schemas/__init__.py), [app/services/__init__.py](backend/app/services/__init__.py) — all **empty**. They mark folders as Python packages so imports like `from app.services import safety_service` work.

#### [pyrightconfig.json](pyrightconfig.json) (project root)
Tells Pyright/Pylance (VS Code) to treat `backend/` as an import root and to use `.venv`, so `from app...` imports resolve in the editor. No runtime effect.

---

### 3.2 [backend/app/main.py](backend/app/main.py) — application entry point

**Why:** creates the FastAPI `app` object that uvicorn serves; wires up cross-cutting concerns.

| Piece | Purpose |
|-------|---------|
| `logging.basicConfig(...)`, `log = getLogger("dslm")` | Uniform log format for all modules. |
| `settings = get_settings()` | Loads config once at import time. |
| `app = FastAPI(title=..., version=...)` | The ASGI app. Name `app` is what `uvicorn app.main:app` refers to. |
| `CORSMiddleware` | Allows the browser at `settings.cors_origin_list` (e.g. `http://localhost:5173`) to call the API; only `GET`/`POST` and `Content-Type` header. |
| `_error(status, code, message)` | Builds the **uniform error body** `{"error": {"code", "message"}}` that the frontend's `chatApi.request()` parses. |
| `@exception_handler(ModelError)` | Any `ModelError` raised anywhere (model timeout, auth failure, message too long, not configured) becomes a JSON error with that error's `status_code`. |
| `@exception_handler(RequestValidationError)` | Replaces FastAPI's default verbose 422 with `invalid_request` + a short message naming the first bad field. |
| `@exception_handler(Exception)` | Catch-all → logs stack trace, returns generic `500 internal_error` (never leaks internals). |
| `app.include_router(health.router / chat.router, prefix="/api/v1")` | Mounts routes, giving `/api/v1/health`, `/api/v1/chat`, `/api/v1/models`. |

- **Called by:** uvicorn (runtime); [tests/test_api.py](backend/tests/test_api.py) (`from app.main import app`).
- **Calls/imports:** `routes.chat`, `routes.health`, `core.config.get_settings`, `services.model_service.ModelError`.

---

### 3.3 [backend/app/core/config.py](backend/app/core/config.py) — settings

**Why:** single source of truth for configuration; keeps secrets on the server only.

- `BACKEND_DIR`, `PROJECT_ROOT` – computed from the file location so paths work regardless of the current working directory.
- `DEFAULT_DATASET` – `PLAN_AND_DATASET/synthetic_bilingual_defence_training_1500_complete.jsonl`, used by the mock.
- `class Settings(BaseSettings)` – typed fields with defaults; `model_config` points to `backend/.env`, `extra="ignore"` so unknown env vars don't crash.
  - API keys are `SecretStr` → they print as `**********` in logs/reprs; read with `.get_secret_value()` (done in `model_service._slot`).
  - `cors_origin_list` property splits the comma-separated `cors_origins` string.
- `get_settings()` decorated with `@lru_cache` → **one `Settings` instance per process** (env is read once; cheap to call everywhere).

- **Called by:** `main.py`, `routes/health.py`, `services/chat_service.py`, `services/model_service.py`, `services/mock_service.py`.

---

### 3.4 [backend/app/schemas/chat.py](backend/app/schemas/chat.py) — API contract

**Why:** defines (and validates) the exact JSON shapes the API accepts and returns. FastAPI uses these for validation, serialization and the `/docs` page. The TypeScript mirror is [frontend/src/types/chat.ts](frontend/src/types/chat.ts) — **keep both in sync**.

| Type | Meaning |
|------|---------|
| `Language = "en" \| "hi"` | Response language. |
| `LearnerLevel = "beginner" \| "technician" \| "instructor"` | Controls explanation depth. |
| `TrainingAction` | `explain_concept`, `explain_simpler`, `key_points`, `quiz_me`, `explain_wrong_answer`. |
| `ModelId = "base_indus" \| "dslm"` | Which model slot. |
| `HistoryMessage` | `{role: user\|assistant, content (1–8000 chars)}` — earlier conversation. |
| `ChatRequest` | Incoming body. `conversation_id` regex `^[A-Za-z0-9_\-]+$`; `message` 1–4000 chars; `history` ≤ 20 items; `learner_answer` / `quiz_question` used only by `explain_wrong_answer`. `ui_language` is accepted but not currently used by the backend. |
| `Quiz` | Structured multiple-choice: `question`, `options[]`, `correct_index`, `explanation`. |
| `ChatResponse` | Outgoing body. `status` is `completed` or `refused`; `mock` flags dataset answers; `quiz` optional; `latency_ms`. |
| `ModelInfo` | One item of `GET /models`: `id`, `label`, `configured`, `mode` (`live`/`mock`/`unavailable`). |
| `ErrorBody`, `ErrorResponse` | Document the error shape for OpenAPI (`responses=` in `routes/chat.py`). |

Because `Literal` types are used, a request with `action: "hack"` or `model: "gpt"` is rejected with 422 before any of our code runs (tested in `test_rejects_unknown_identifiers`).

- **Imported by:** `routes/chat.py`, `services/chat_service.py`, `services/model_service.py`, `services/mock_service.py`, `services/safety_service.py`.

---

### 3.5 API routes

#### [backend/app/api/routes/health.py](backend/app/api/routes/health.py)
- `router = APIRouter(tags=["health"])`
- `GET /health` → `{"status": "ok", "service": "defence-training-dslm"}`.
- **Why:** liveness probe. **Called by** the frontend's `checkHealth()` ([chatApi.ts](frontend/src/services/chatApi.ts)) every 15 s via `useBackendStatus`, and by `test_health`.

#### [backend/app/api/routes/chat.py](backend/app/api/routes/chat.py)
Thin HTTP layer — **no business logic here** by design.
- `POST /chat` (`response_model=ChatResponse`) → `await handle_chat(req)` in `chat_service`. The `responses={422,502,503,504}` dict only documents error shapes in OpenAPI.
- `GET /models` → `list_models()` in `model_service`.
- **Called by:** frontend `sendChat()` and `fetchModels()`; tests.

---

### 3.6 Services (business logic)

#### [backend/app/services/chat_service.py](backend/app/services/chat_service.py) — orchestration + prompt building

**Why:** the "brain" of a chat request: enforces limits, applies safety, builds the prompt from the UI controls, picks the model, packages the response.

| Symbol | Purpose |
|--------|---------|
| `_LEVEL_GUIDANCE`, `_ACTION_GUIDANCE`, `_LANGUAGE_GUIDANCE` | Dicts mapping each dropdown value to an instruction sentence for the LLM. |
| `SYSTEM_PROMPT` | Base persona + scope rules (generic, synthetic, non-operational; Markdown output). |
| `_validated_history(history)` | Client history is untrusted → keep only the last `max_history_messages` and cap each to 4000 chars. |
| `build_messages(req)` | Produces an **OpenAI-style** message list: `[system(SYSTEM_PROMPT + level + action + language), ...history, user]`. For `explain_wrong_answer` the user message becomes `"Quiz question: … / My answer: … / Topic: …"`. |
| `handle_chat(req)` | 1) `len(message) > max_message_chars` → `ModelError("message_too_long", 422)`. 2) Replace history with trimmed copy. 3) Generate `message_id = "msg_<12 hex>"`, start timer. 4) `safety_service.check_text(message + learner_answer)`; blocked → `refused()` response. 5) `get_provider(req.model).generate(GenerationRequest(req, build_messages(req)))`. 6) `check_text(result.answer)`; blocked → `refused()`. 7) Return `ChatResponse(status="completed", mock, quiz, latency_ms)`. |
| inner `refused()` | Builds a `status="refused"` response with the localized refusal text. Note: refusal is **HTTP 200**, not an error — the UI shows it as an "Outside scope" tag. |

- **Called by:** `routes/chat.py`.
- **Calls:** `config.get_settings`, `safety_service.check_text / refusal_message`, `model_service.get_provider / GenerationRequest / ModelError`.

#### [backend/app/services/model_service.py](backend/app/services/model_service.py) — model routing & real-model adapter

**Why:** isolates "how do we talk to a model" from everything else. Swapping the real serving API only requires editing this file.

| Symbol | Purpose |
|--------|---------|
| `MODEL_LABELS` | Display names for the two slots. |
| `ModelError(code, message, status_code=502)` | Domain exception; converted to JSON by `main.py`. Raised here, in `chat_service`, and caught nowhere else (by design). |
| `GenerationRequest` (dataclass) | What providers receive: original `ChatRequest` + built `messages`. |
| `GenerationResult` (dataclass) | What providers return: `answer`, optional `quiz`, `mock` flag. |
| `ModelProvider` (Protocol) | Interface: `model_id` + `async generate(gen) -> GenerationResult`. Both providers satisfy it (duck typing). |
| `RemoteModelProvider` | Real model over HTTP. `_build_payload()` → OpenAI chat-completions body (`model`, `messages`, `max_tokens`, `temperature`). `generate()` posts with `Authorization: Bearer <key>` via `httpx.AsyncClient`, maps timeout → 504 `model_timeout`, connection error → 502 `model_unreachable`, 401/403 → `model_auth_failed`, other ≥400 → `model_error`, empty → `model_empty_response`. `_parse_answer()` tolerates several response formats (OpenAI `choices`, `{"answer"}`, TGI `generated_text`, HF list). **"ADAPT HERE"** comment marks where to change for the real endpoint. |
| `_slot(model_id, s)` | Returns `(url, key, model_name)` for a slot. |
| `is_configured(model_id)` | True only if both URL **and** key are non-empty. |
| `get_provider(model_id)` | Configured → `RemoteModelProvider`; else if `mock_when_unconfigured` → `MockModelProvider` (imported lazily to avoid a circular import, since `mock_service` imports from this module); else → `ModelError("model_unavailable", 503)`. |
| `list_models()` | Builds `ModelInfo` list with `mode = live / mock / unavailable`. |

- **Called by:** `chat_service.handle_chat` (`get_provider`), `routes/chat.models` (`list_models`), `main.py` (`ModelError`), `mock_service` (`GenerationRequest`, `GenerationResult`).

#### [backend/app/services/mock_service.py](backend/app/services/mock_service.py) — deterministic dataset-based mock model

**Why:** lets the full product be demoed with no real model. Answers are drawn from the **train split** of the synthetic JSONL dataset (validation/test never read, so they stay clean for evaluation). Deterministic = same input → same output (hashing, no randomness).

**Dataset record shape** (one JSON per line): `id, domain, concept, language, learner_level, task, instruction, response, split, ...`. `task` values used: `concept_explanation`, `technician_explanation`, `beginner_explanation`, `key_points`, `quiz_generation`, `misconception_correction`, `learning_path`.

| Symbol | Purpose |
|--------|---------|
| `_LEVEL_TO_DATASET` | UI says "technician", dataset says "intermediate". |
| `_KEYWORD_FALLBACK` | English + Hindi keywords → concept (e.g. "sonar" → "sound propagation") when the exact concept name isn't in the question. |
| `_DEF_PREFIXES` | Line prefixes (`Definition:`, `परिभाषा:` …) used to harvest a one-line definition per concept/language. |
| `_norm`, `_first_sentence`, `_stable_int` | Normalize text; take first sentence (handles `.` and Hindi `।`); SHA-256-based stable integer for deterministic choices. |
| `class KnowledgeBase` | Built once from records. Indexes: `by_key[(concept, task, language)] → records`, `definitions[(concept, lang)]`, `domain_of[concept]`. `concepts` sorted longest-first so "signal-to-noise ratio" matches before "signal". Methods: `definition()`, `find_concept(texts)`, `record(concept, task, lang, level)` (prefers same level), `related_concepts()` (same domain, used for quiz distractors). |
| `get_knowledge_base()` (`@lru_cache`) | Reads the JSONL once per process, keeps `split == "train"`. Missing file → warning + empty KB (answers become the "topic not found" message). |
| `to_markdown(text)` | Converts dataset's line-based text to Markdown: bolds `Label: value`, formats `Q1. … A: …` pairs, keeps lists tight. |
| `_mask_subject(definition)` | "Reverberation is …" → "It is …" so quiz options don't give the answer away. |
| `_T` | Fallback **templates** per task & language, used when the dataset lacks a matching record. |
| `_TXT` | Small UI-ish strings (quiz question text, "Your answer", "topic not found" …) in en/hi. |
| `class MockModelProvider` | Implements `ModelProvider`. `generate()`: find concept from current message → quiz question → previous user messages (that's how *"Explain it more simply"* knows the topic). No concept → "topic not found" + example topics. `base_indus` → `_base_answer()` (deliberately plain, so **Compare** mode shows a contrast). `dslm` → `_dslm_answer()` which maps action → task: `explain_concept` (technician → technician_explanation; instructor → concept_explanation + learning_path as "Suggested lesson flow"), `explain_simpler` → beginner_explanation, `key_points`, `quiz_me` → quiz_generation text **plus** structured `Quiz` from `_quiz()`, `explain_wrong_answer` → learner's answer + misconception_correction + correct idea + "try again" hint. |
| `_quiz()` | Correct option = first sentence of the concept definition; 3 distractors from related concepts' definitions; deterministic rotation so the right answer isn't always A. |

- **Called by:** `model_service.get_provider` (lazy import).
- **Calls:** `config.get_settings` (dataset path), schema types, `model_service.GenerationRequest/GenerationResult`.

#### [backend/app/services/safety_service.py](backend/app/services/safety_service.py) — scope guard

**Why:** enforces the "non-operational training only" boundary on both **input** and **model output**. Explicitly a **placeholder** (simple regex list), not a complete safety filter.

- `_OUT_OF_SCOPE_PATTERNS` → compiled case-insensitive regexes (e.g. "classified", "exact frequencies", "how to jam/disable…", weapon targeting, exploit code, evading detection).
- `SafetyResult(allowed, reason)` dataclass.
- `check_text(text)` → first matching pattern blocks.
- `refusal_message(language)` → localized Markdown refusal (en/hi).
- **Called by:** `chat_service.handle_chat` (twice per request).

---

### 3.7 [backend/tests/test_api.py](backend/tests/test_api.py)

Integration tests using FastAPI `TestClient` (in-process, no server needed). With no keys configured they exercise the **mock** path.

| Test | Verifies |
|------|----------|
| `test_health` | `/health` body. |
| `test_models_lists_both_slots` | Both model IDs returned. |
| `test_all_actions_both_languages` | 5 actions × 2 languages × 3 levels all return `completed` with non-empty answers. |
| `test_quiz_is_structured` | `quiz_me` returns valid `options` + `correct_index`. |
| `test_follow_up_uses_history_topic` | Topic is recovered from `history` ("reverberation"). |
| `test_base_model_mock` | `base_indus` returns `mock: true`. |
| `test_rejects_unknown_identifiers` | Bad enums → 422 `invalid_request` (custom handler). |
| `test_rejects_empty_message` | Empty message → 422. |
| `test_out_of_scope_refused` | Safety filter → `status: "refused"`. |

`backend/.pytest_cache/` is auto-generated by pytest — not source code.

---

## 4. Frontend (`frontend/`) — React 18 + TypeScript + Vite

**Run:** `npm install` then `npm run dev` (port 5173) · **Build:** `npm run build` · **Type-check:** `npm run typecheck`.

### 4.1 Config / tooling files

| File | Purpose |
|------|---------|
| [package.json](frontend/package.json) | Scripts (`dev`, `build` = `tsc -b && vite build`, `preview`, `typecheck`) and deps: `react`, `react-dom`, `react-markdown` + `remark-gfm` (render model answers incl. tables/lists), `lucide-react` (icons). Dev: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/*`. |
| `package-lock.json` | Exact installed versions (auto-generated by npm). |
| [vite.config.ts](frontend/vite.config.ts) | Enables the React plugin (JSX, Fast Refresh) and fixes the dev port to **5173** (matches backend `CORS_ORIGINS`). |
| [tsconfig.json](frontend/tsconfig.json) | Strict TS; `noEmit` (Vite does the bundling, `tsc` only type-checks); `jsx: react-jsx`; `noUnusedLocals/Parameters`. Includes `src/`. |
| `tsconfig.tsbuildinfo` | Incremental build cache from `tsc -b` — generated, not source. |
| [index.html](frontend/index.html) | The single HTML page. Loads Inter + Noto Sans Devanagari fonts (for Hindi), favicon, `<div id="root">` and `<script src="/src/main.tsx">` — Vite's entry. |
| [public/shield.svg](frontend/public/shield.svg) | Favicon; files in `public/` are served as-is at `/`. |
| [.env.example](frontend/.env.example) / `.env.local` | `VITE_API_BASE_URL` (backend URL), `VITE_USE_MOCK` (browser-only mock, no backend), `VITE_REQUEST_TIMEOUT_MS`. `VITE_*` vars are **baked into the browser bundle**, so never put API keys here. `.env.local` is your local copy (currently identical to the example). |
| [src/vite-env.d.ts](frontend/src/vite-env.d.ts) | TypeScript types for `import.meta.env.VITE_*` so `chatApi.ts` gets autocompletion/type-safety. |

### 4.2 Entry points

#### [src/main.tsx](frontend/src/main.tsx)
Bootstraps React: `createRoot(#root).render(<StrictMode><App/></StrictMode>)` and imports the global stylesheet. `StrictMode` double-invokes effects in dev to surface bugs (that's why you may see two `/health` calls on startup in dev).
- **Called by:** `index.html`.

#### [src/App.tsx](frontend/src/App.tsx) — root component / controller

**Why:** owns UI-level state and connects the three hooks to the components. It's the only place that knows how a click turns into `session.ask(...)`.

State & hooks:
- `prefs = usePreferences()` – level / language / modelMode (persisted).
- `backend = useBackendStatus()` – API status + model list.
- `session = useTrainingSession()` – turns, `busy`, `lastTopic`, `ask/rerun/stop/reset`.
- `t = getStrings(prefs.language)` – translated strings, memoized.
- Local: `input` (textarea text), `action` (selected training action), `error` (validation message), `inputRef` (to focus the textarea).

Handlers:
| Handler | Triggered from | Logic |
|---------|----------------|-------|
| `useEffect` on language | — | Sets `<html lang>` for correct font shaping / accessibility. |
| `changeLanguage(lang)` | `LearnerProfile` language buttons | If the textarea still holds the untouched sample question, swap it to the other language's sample; then save preference. |
| `selectAction(a)` | `TrainingActions` sidebar, follow-up chip | Sets action. For `explain_wrong_answer`, clears the box (it now expects the *learner's answer*) and focuses it. |
| `handleAsk()` | `QuestionComposer` (button/Enter) | `explain_wrong_answer`: send `question = lastTopic`, `learnerAnswer = text`, then reset action to `explain_concept`. Text present: normal ask. Empty box + follow-up action + existing topic: act on `lastTopic`. Otherwise show "Type a question first". |
| `handleFollowUp(a, turn)` | Follow-up chips in `ResponsePanel` | Re-asks the same topic with a different action (wrong-answer chip just switches mode). |
| `handleExplainWrong(answer, question, turn)` | `QuizBlock` "Explain my wrong answer" | Sends `explain_wrong_answer` with the picked option and quiz question. |
| `handleReset()` | Footer "Reset demo" | Aborts requests, new conversation id, clears turns, restores defaults. |

Renders: `Header`, sidebar (`LearnerProfile`, `TrainingActions`), hero text, `QuestionComposer`, `ResponsePanel`, footer.

### 4.3 Types — [src/types/chat.ts](frontend/src/types/chat.ts)

TypeScript mirror of the backend schemas plus UI-only types.
- **Mirrors backend:** `Language`, `LearnerLevel`, `TrainingAction`, `ModelId`, `HistoryMessage`, `ChatRequest`, `Quiz`, `ChatResponse`, `ModelInfo`.
- **Constant arrays** `LEARNER_LEVELS`, `LANGUAGES`, `TRAINING_ACTIONS`, `MODEL_MODES` – drive the button lists in the sidebar and validate values loaded from localStorage.
- **UI-only:** `ModelMode` (`dslm | base_indus | compare`), `ErrorKind`, `ApiErrorShape`, `ResultStatus` (`pending/completed/refused/error/cancelled`), `ModelResult` (one model's outcome), `Turn` (one question + its results + the exact `history` sent, so Retry resends identical context), `BackendStatus`.
- **Imported by:** almost every frontend file.

### 4.4 Services (network layer)

#### [src/services/chatApi.ts](frontend/src/services/chatApi.ts)
**Why:** the only file that talks HTTP to the backend.
- `API_BASE_URL`, `USE_MOCK`, `TIMEOUT_MS` – from `import.meta.env`.
- `class ApiError` – error with `kind` (`network/timeout/server/validation/cancelled`) + `code`; `toShape()` gives a plain object storable in React state.
- `request<T>(path, init, signal, timeoutMs)` – generic fetch wrapper: own `AbortController` linked to the caller's `signal` (for **Stop**) and to a timer (for **timeout**); distinguishes timeout vs user-cancel vs network failure; parses the backend's `{"error":{code,message}}`; maps 422 → `validation`, 504 → `timeout`, others → `server`.
- `sendChat(req, signal)` → `POST /api/v1/chat` (or `mockChat`). **Called by** `useTrainingSession.run`.
- `checkHealth()` → `GET /api/v1/health` with 5 s timeout, returns boolean. **Called by** `useBackendStatus.refresh`.
- `fetchModels()` → `GET /api/v1/models`. **Called by** `useBackendStatus.refresh`.
- `API_BASE_URL` also **used by** `ConnectionStatus` (tooltip).

#### [src/services/mockApi.ts](frontend/src/services/mockApi.ts)
**Why:** browser-only fake backend when `VITE_USE_MOCK=true` (e.g. demo laptop with no Python). Much simpler than the backend mock.
- `mockChat(req, signal)` – after 600 ms resolves a `ChatResponse` with a placeholder Markdown answer (and a fixed quiz for `quiz_me`); honours abort.
- `mockModels()` – both models in `mock` mode.
- **Called by:** `chatApi.ts` only.

### 4.5 Hooks (state logic)

#### [src/hooks/usePreferences.ts](frontend/src/hooks/usePreferences.ts)
Stores `{level, language, modelMode}` in `localStorage` key `dslm.preferences.v1`. `load()` validates each value against the constant arrays (bad/old data → defaults; storage blocked → defaults). Returns values + `setLevel/setLanguage/setModelMode`.
- **Called by:** `App.tsx`.

#### [src/hooks/useBackendStatus.ts](frontend/src/hooks/useBackendStatus.ts)
Calls `refresh()` on mount and every **15 s**: `checkHealth()` → status `online/offline` (or `mock`); if online, `fetchModels()` (keeps last list on failure). Returns `{status, models, refresh}`.
- **Called by:** `App.tsx`; `status` → `Header` → `ConnectionStatus`; `models` → `LearnerProfile` (Live/Mock/Not configured dots); `refresh` → clicking the status pill.

#### [src/hooks/useTrainingSession.ts](frontend/src/hooks/useTrainingSession.ts) — conversation engine
**Why:** holds the conversation and runs requests, including parallel requests in Compare mode, cancel, and retry.

| Symbol | Purpose |
|--------|---------|
| `MAX_HISTORY = 8` | Messages of context sent (matches backend `MAX_HISTORY_MESSAGES`). |
| `newId(prefix)` | Time + random ids for conversations and turns. |
| `targetsFor(mode)` | `compare` → `['dslm','base_indus']`, else the single model. |
| `toErrorShape(e)` | Normalizes any thrown value into `ApiErrorShape`. |
| `buildHistory(turns)` | From completed turns: user question (+ "My answer: …") and the first model's answer → last 8 messages. |
| `turns` state + `turnsRef` | `turnsRef` always has the latest value so async callbacks don't read stale state; `commit()` updates both. |
| `conversationId` ref | Sent with every request; renewed on reset. |
| `controllers` ref (`Map<"turnId:model", AbortController>`) | One controller per in-flight request; re-running aborts the previous one for the same key. |
| `setResult(turnId, model, result)` | Immutable update of one model's result inside one turn. |
| `run(turn, model)` | Marks pending → `sendChat` → stores `completed/refused` response or `error/cancelled`. |
| `ask(params)` | Creates a `Turn` and calls `run` for each target model. **Called by** `App.tsx` handlers. |
| `rerun(turnId, model)` | Re-sends with the turn's saved context. **Called by** Retry (`ErrorMessage`) and Regenerate (`MessageActions`) via `ResponsePanel.onRerun`. |
| `stop()` | Aborts all in-flight requests. **Called by** the composer's Stop button. |
| `reset()` | Stop + new conversation id + clear turns. **Called by** footer reset. |
| `busy` | Any result `pending` → disables send/follow-ups. |
| `lastTopic` | Latest question that wasn't a wrong-answer submission — the subject follow-up actions operate on. |

### 4.6 i18n (translations)

| File | Purpose |
|------|---------|
| [src/i18n/en.ts](frontend/src/i18n/en.ts) | All English UI strings in one nested object; `export type Strings = typeof en` makes this the **schema** for every language. |
| [src/i18n/hi.ts](frontend/src/i18n/hi.ts) | Hindi strings typed as `Strings` — TypeScript errors if a key is missing. |
| [src/i18n/index.ts](frontend/src/i18n/index.ts) | `getStrings(language)` lookup; re-exports `Strings`. **Called by** `App.tsx`; the resulting `t` object is passed as a prop to every component (no React context needed). |

Note: the UI language and the answer language are the same setting (`prefs.language`).

### 4.7 Components

#### Layout
- [components/layout/Header.tsx](frontend/src/components/layout/Header.tsx) – brand title, three info badges (Local demo / Synthetic data / Non-operational, with tooltips) and `ConnectionStatus`. **Used by** `App.tsx`.

#### Common
- [components/common/ConnectionStatus.tsx](frontend/src/components/common/ConnectionStatus.tsx) – coloured pill (`status-checking/online/offline/mock` CSS classes); click calls `onRefresh` (= `useBackendStatus.refresh`); tooltip shows `API_BASE_URL`. **Used by** `Header`.
- [components/common/ErrorMessage.tsx](frontend/src/components/common/ErrorMessage.tsx) – translated summary per `error.kind`, backend detail for server/validation errors, **Retry** button. **Used by** `ResultCard` in `ResponsePanel`.
- [components/common/LoadingIndicator.tsx](frontend/src/components/common/LoadingIndicator.tsx) – three animated dots + label, `role="status"`. **Used by** `ResultCard` while pending.

#### Training (sidebar)
- [components/training/LearnerProfile.tsx](frontend/src/components/training/LearnerProfile.tsx) – radio-style button groups for level, language, and model mode (DSLM / Base Indus / Compare), plus a list showing each model's backend mode (Live / Mock / Not configured) from `GET /models`. Calls `onLevel` / `onLanguage` (= `App.changeLanguage`) / `onModelMode`. **Used by** `App.tsx`.
- [components/training/TrainingActions.tsx](frontend/src/components/training/TrainingActions.tsx) – the five action buttons; calls `onAction` (= `App.selectAction`). **Used by** `App.tsx`.

#### Chat (main panel)
- [components/chat/QuestionComposer.tsx](frontend/src/components/chat/QuestionComposer.tsx) – auto-growing textarea (max 220 px, `maxLength 2000`), Enter to send / Shift+Enter newline (ignores IME composition for Hindi typing), placeholder/hint switch for wrong-answer mode, chips summarizing current settings, **Ask** ↔ **Stop** button depending on `busy`. Uses `forwardRef` so `App` can focus it; merges the forwarded ref with an internal ref used for resizing. **Used by** `App.tsx`.
- [components/chat/ResponsePanel.tsx](frontend/src/components/chat/ResponsePanel.tsx) – empty-state message or the list of turns. Each turn: trainee header (action/level/language chips; shows learner answer + quiz question for wrong-answer turns) and one `ResultCard` per model (side-by-side `compare` layout when 2). Follow-up chips (`explain_simpler`, `key_points`, `quiz_me`, `explain_wrong_answer`) appear under the latest completed turn. Auto-scrolls to the newest turn. Internal **`ResultCard`**: model name/icon, `Mock` tag, `Outside scope` tag, latency; then `LoadingIndicator` / `ErrorMessage` / (`Markdown` + `QuizBlock` + `MessageActions`). **Used by** `App.tsx`.
- [components/chat/Markdown.tsx](frontend/src/components/chat/Markdown.tsx) – `react-markdown` + GFM; `skipHtml` so raw HTML in model output is **never rendered** (XSS safety); links open in a new tab with `noopener noreferrer`. **Used by** `ResultCard`.
- [components/chat/QuizBlock.tsx](frontend/src/components/chat/QuizBlock.tsx) – interactive multiple choice from `response.quiz`: options A/B/C/D, locks after a pick, highlights correct/wrong, shows explanation; on a wrong pick offers **Explain my wrong answer** (→ `onExplainWrong(pickedOption, question)` → `App.handleExplainWrong`) and **Try again** (local reset). Keyed by `message_id` so state resets on regenerate. **Used by** `ResultCard`.
- [components/chat/MessageActions.tsx](frontend/src/components/chat/MessageActions.tsx) – **Copy** (Clipboard API with `execCommand` fallback for non-HTTPS LAN demos; shows "Copied" for 1.5 s) and **Regenerate** (→ `onRerun`). **Used by** `ResultCard`.

### 4.8 Styles — [src/styles/globals.css](frontend/src/styles/globals.css)
Single global stylesheet (imported once in `main.tsx`). Dark theme defined by CSS variables on `:root` (`--bg`, `--surface`, `--cyan`, `--ok`, `--bad`, …). Sections: Header, Layout (sidebar sticky on tall screens), Cards, Hero, Composer, Response (incl. `.compare` two-column grid, `status-*` result cards), Quiz (`is-correct`/`is-wrong`), Loading/errors, Footer, Responsive breakpoints (900 px, 600 px) and `prefers-reduced-motion`. Avoids letter-spacing on Devanagari text because it breaks conjunct characters. Class names in components map directly to sections here.

---

## 5. Who-calls-whom quick reference

### Backend
```
uvicorn ─► main.app
main ─► routes.health.router, routes.chat.router, config.get_settings, model_service.ModelError
routes.health.health ─► config.get_settings
routes.chat.chat ─► chat_service.handle_chat
routes.chat.models ─► model_service.list_models
chat_service.handle_chat ─► safety_service.check_text (x2), safety_service.refusal_message,
                            build_messages, _validated_history, model_service.get_provider,
                            provider.generate
model_service.get_provider ─► is_configured ─► _slot
                           ─► RemoteModelProvider(...).generate ─► httpx ─► real model API
                           ─► mock_service.MockModelProvider(...).generate
mock_service.MockModelProvider ─► get_knowledge_base ─► dataset JSONL (train split)
```

### Frontend
```
index.html ─► main.tsx ─► App
App ─► usePreferences, useBackendStatus, useTrainingSession, getStrings
     ─► Header ─► ConnectionStatus
     ─► LearnerProfile, TrainingActions
     ─► QuestionComposer
     ─► ResponsePanel ─► ResultCard ─► LoadingIndicator | ErrorMessage | Markdown, QuizBlock, MessageActions
useBackendStatus ─► chatApi.checkHealth, chatApi.fetchModels  ─► GET /api/v1/health, /models
useTrainingSession.run ─► chatApi.sendChat ─► POST /api/v1/chat   (or mockApi.mockChat)
```

### Frontend action → backend effect
| UI control | Request field | Backend effect |
|------------|---------------|----------------|
| Learner level | `learner_level` | `_LEVEL_GUIDANCE` in prompt; mock picks level-specific record/task. |
| Language | `language` | `_LANGUAGE_GUIDANCE`; mock uses en/hi records; refusal text language. |
| Training action | `action` | `_ACTION_GUIDANCE`; mock maps to dataset `task`; `quiz_me` adds structured `quiz`. |
| Model / Compare | `model` (one request per model) | `get_provider()` slot choice. |
| Earlier turns | `history` | Appended to prompt; mock uses it to find the topic for follow-ups. |
| Quiz wrong pick / wrong-answer mode | `learner_answer`, `quiz_question` | Special user message in `build_messages`; mock's correction answer. |

---

## 6. How to extend

- **Connect the real models:** fill `INDUS_*` / `DSLM_*` in `backend/.env`. If the serving API isn't OpenAI-compatible, edit `RemoteModelProvider._build_payload` and `_parse_answer` in [model_service.py](backend/app/services/model_service.py). The UI's model list will switch to **Live** automatically.
- **Add a training action:** add it to `TrainingAction` in [schemas/chat.py](backend/app/schemas/chat.py) **and** [types/chat.ts](frontend/src/types/chat.ts) (+ `TRAINING_ACTIONS`), add `_ACTION_GUIDANCE` text in [chat_service.py](backend/app/services/chat_service.py), handle it in `MockModelProvider._dslm_answer`, and add labels in [en.ts](frontend/src/i18n/en.ts) / [hi.ts](frontend/src/i18n/hi.ts) (and `LABEL` in [mockApi.ts](frontend/src/services/mockApi.ts)).
- **Add a language:** extend `Language` on both sides, add guidance/refusal/templates in the backend, and a new `src/i18n/<lang>.ts` typed as `Strings`.
- **Strengthen safety:** replace the regex list in [safety_service.py](backend/app/services/safety_service.py) with a reviewed policy/classifier; keep the `check_text` → `SafetyResult` interface so `chat_service` needn't change.

---

## 7. Notes & observations from reading the code

- **Limits differ by layer:** schema allows `message` up to 4000 chars, but `handle_chat` rejects > `MAX_MESSAGE_CHARS` (default 2000) and the textarea caps at 2000. History items allow 8000 chars in the schema but are trimmed to 4000 in `_validated_history`.
- `ui_language` is sent by the frontend and accepted by the schema but not used by the backend yet.
- Safety refusals return **HTTP 200 with `status: "refused"`**, not an error code.
- The two mocks are different: the **backend mock** (dataset-driven, realistic) is used whenever the backend runs without keys; the **frontend mock** (`VITE_USE_MOCK=true`) is a generic placeholder for when no backend exists.
- Possible edge case in `useTrainingSession.run`: if **Stop** is pressed after the HTTP response has arrived but before its JSON finishes parsing, `run` returns early on `controller.signal.aborted` without updating the result, so that card could stay `pending` (and `busy` stay true) until **Reset**. Setting a `cancelled` result in that branch would close the gap.
- Generated / non-source items you can ignore: `backend/.pytest_cache/`, `__pycache__/`, `frontend/node_modules/`, `frontend/tsconfig.tsbuildinfo`, `package-lock.json`.
