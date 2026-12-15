# Defence Training DSLM

**Project status:** Frontend-first prototype plan; implementation status
must be updated as features are completed.\
**Deployment strategy:** Local-first, with an architecture that can be
deployed to a controlled hosted environment later.\
**Primary UI:** React + TypeScript.\
**Backend target:** Python + FastAPI.\
**Model target:** Project Indus base model, followed by a
LoRA/PEFT-adapted model after training and evaluation.

------------------------------------------------------------------------

## 0. Implementation status and quick start

  -----------------------------------------------------------------------
  Component                       Status
  ------------------------------- ---------------------------------------
  React + TS booth frontend       Implemented (`frontend/`)
  (`image` reference layout)

  FastAPI backend: health, chat,  Implemented (`backend/`), with tests
  models

  Base Project Indus connection   **API key slot ready, not connected**
                                  (`INDUS_API_KEY`, `INDUS_API_URL`)

  Adapted DSLM connection         **API key slot ready, not connected**
                                  (`DSLM_API_KEY`, `DSLM_API_URL`)

  Mock answers                    Built from the `train` split of the
                                  dataset; used while a slot is empty
  -----------------------------------------------------------------------

**Run locally (two terminals, from the project root):**

``` powershell
# Backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
copy backend\.env.example backend\.env      # then fill in the API keys later
uvicorn app.main:app --reload --app-dir backend
```

``` powershell
# Frontend
cd frontend
npm install
copy .env.example .env.local
npm run dev                                 # http://localhost:5173
```

**Adding the two API keys later:** edit `backend/.env` and set both the
key and the URL for each model slot. A slot switches from *Mock* to
*Live* automatically once both are set (the sidebar's model status shows
which mode each one is in). The HTTP call is in `RemoteModelProvider`
in `backend/app/services/model_service.py`. It assumes an
OpenAI-compatible chat-completions endpoint by default, so change
`_build_payload` / `_parse_answer` there if the real API looks different.
Keys stay on the backend and never go in `frontend/.env*`.

Backend tests: `cd backend && ..\.venv\Scripts\python -m pytest -q`.

## 1. Project overview

Defence Training DSLM is a bilingual, domain-oriented technical-training
assistant intended to demonstrate how a language model can respond as a
structured trainer rather than a generic chatbot.

The planned application provides a ChatGPT-style interface where a
trainee can submit a question, select a learner level and language,
receive a response from a backend-connected language model, and request
follow-up learning actions such as a simpler explanation, key points, a
quiz, or corrective feedback.

The project has two connected but separate workstreams:

1.  **Application workstream:** Build the frontend, define the API
    contract, implement the backend and connect it to model inference.
2.  **Model workstream:** Validate the synthetic dataset, run the base
    model, fine-tune using LoRA/PEFT, evaluate the adapted model, and
    make it available through the same inference interface.

The frontend and backend should be developed against a mock response
service first. This lets the application be tested before model
fine-tuning is complete. The model can then be replaced behind the API
without redesigning the frontend.

### Project goals

-   Provide a clear, responsive ChatGPT-like training interface.
-   Support English and Hindi UI/model interactions.
-   Support learner profiles: Beginner, Technician and Instructor.
-   Preserve the existing training actions: Explain Concept, Explain
    Simpler, Key Points, Quiz Me and Explain Wrong Answer.
-   Send user prompts to a backend through a documented API.
-   Keep model loading, inference, safety checks and model routing out
    of the browser.
-   Start locally and keep the deployment path configurable.
-   Compare Base Project Indus with the adapted DSLM using the same
    holdout prompts.
-   Keep synthetic educational content clearly labelled as
    non-authoritative.

## 2. Current source assets and implementation status

The following source assets have been supplied for this project:

  ------------------------------------------------------------------------------------------------------------
  Asset                                                        Purpose                 Current status
  ------------------------------------------------------------ ----------------------- -----------------------
  `Defence_Training_DSLM_MVP_README.md`                        Original MVP objective, Supplied
                                                               dataset counts,         
                                                               domains, behavior and   
                                                               safety boundaries       

  `synthetic_bilingual_defence_training_1500_complete.jsonl`   Synthetic bilingual     Supplied; schema/sample
                                                               instruction dataset     inspected

  `image.png`                                                  Existing dark navy/cyan Supplied
                                                               frontend reference      
  ------------------------------------------------------------------------------------------------------------

**Important status distinction:** the assets above do not, by
themselves, establish that a React frontend, FastAPI backend,
model-serving API, fine-tuning pipeline or deployment configuration has
already been implemented. Treat the features described in this document
as planned until they exist in the repository and have been tested.

The original MVP note specified a local Streamlit booth UI. The approved
direction for this project is now **React + TypeScript as the primary
frontend**. If the Streamlit booth UI is still required for a separate
demonstration, it can be retained as an optional client of the same
backend API; it is not the primary frontend described here.

## 3. Dataset

**File:** `synthetic_bilingual_defence_training_1500_complete.jsonl`

The supplied project README reports the following dataset distribution:

  Category               Count
  -------------------- -------
  Total records          1,500
  English                  705
  Hindi                    625
  Bilingual                170
  Training split         1,200
  Validation split         150
  Holdout test split       150

The dataset is described as AI-generated, generic, synthetic,
non-sensitive and non-operational. These counts are source-reported and
should be re-verified with a dataset validation script before training.

### Dataset record structure

A sample JSONL record contains fields including:

-   `id`
-   `domain`
-   `concept`
-   `language`
-   `learner_level`
-   `task`
-   `instruction`
-   `response`
-   `data_class`
-   `source_type`
-   `requires_sme_review`
-   `operational_content_allowed`
-   `content_note`
-   `split`

Each line should be parsed as an independent JSON object. Before
training, validate required fields, JSON syntax, split labels, record
counts, duplicate IDs, empty instruction/response fields and
language/task consistency.

### Domains

-   Underwater acoustics fundamentals
-   Maritime/navigation fundamentals
-   Communication systems fundamentals
-   Radar/sensor fundamentals
-   Equipment maintenance principles
-   Safety/training practices
-   Cybersecurity awareness
-   Technical terminology/glossary

### Split policy

-   Train only on records marked `train`.
-   Use `validation` during development and
    hyperparameter/model-selection work.
-   Keep `test` untouched until final evaluation.
-   Do not merge validation or holdout-test records into training.
-   Use the same held-out prompts to compare the base and adapted
    models.

## 4. User experience and frontend requirements

The UI should retain the visual direction of `image.png`: dark navy
surfaces, cyan accents, readable typography, a compact sidebar and a
clear central conversation area.

### 4.1 Main layout

The planned application has:

-   **Sidebar:** New Chat, conversation history, search, rename/delete
    actions, and collapsible navigation.
-   **Chat header:** Project branding, backend connection status,
    selected model label and training configuration access.
-   **Conversation panel:** User and assistant messages,
    Markdown-formatted answers and message actions.
-   **Composer:** Multi-line prompt input, Send button, Enter-to-send
    and Shift+Enter-for-newline behavior.
-   **Training controls:** Learner level, language and action selector.
-   **Status/error area:** Loading state, retryable failures, backend
    unavailable state and timeout feedback.
-   **Content notice:** Clear notice that outputs are synthetic
    educational material and not authoritative defence guidance.

### 4.2 Learner profiles

The UI should preserve these profiles:

-   **Beginner:** Requests introductory explanations and avoids assuming
    prior knowledge.
-   **Technician:** Requests more technical conceptual explanations
    while remaining within approved non-operational scope.
-   **Instructor:** Requests structured explanations or
    teaching-oriented material.

These selections are prompt/context inputs. They do not guarantee that
the model will follow the selected level; behavior must be evaluated.

### 4.3 Language selection

-   English (`en`)
-   Hindi (`hi`)

The interface language and the requested response language should be
represented explicitly in the API request. Bilingual dataset records may
support bilingual responses, but response quality must be tested rather
than assumed.

### 4.4 Training actions

  ------------------------------------------------------------------------
  Action ID                UI label                Intended behavior
  ------------------------ ----------------------- -----------------------
  `explain_concept`        Explain Concept         Provide a structured
                                                   conceptual explanation
                                                   of the user's question.

  `explain_simpler`        Explain Simpler         Simplify the current
                                                   topic or previous
                                                   assistant response.

  `key_points`             Key Points              Return a concise
                                                   summary of the key
                                                   ideas.

  `quiz_me`                Quiz Me                 Generate a
                                                   knowledge-check quiz;
                                                   structured
                                                   choices/answers can be
                                                   supported by a defined
                                                   response schema.

  `explain_wrong_answer`   Explain Wrong Answer    Explain a misconception
                                                   based on the learner's
                                                   submitted answer and
                                                   relevant conversation
                                                   context.
  ------------------------------------------------------------------------

These actions must be functional controls, not decorative buttons. They
should call the same chat API with different `action` values and enough
conversation context to act on the current topic.

### 4.5 Chat behavior

Planned frontend functionality:

-   Send a prompt and display it immediately in the conversation.
-   Display a pending/loading state while the API is processing.
-   Render assistant Markdown safely.
-   Preserve conversation context for follow-up questions.
-   Copy an assistant response.
-   Retry a failed request.
-   Regenerate an answer where supported.
-   Stop/cancel a generation where supported by the backend.
-   Start, switch, rename and delete conversations.
-   Persist basic preferences locally.
-   Handle empty prompts, network failures, API errors and timeouts.
-   Support responsive desktop and smaller-screen layouts.

Conversation history stored only in browser local storage is local to
that browser profile and is not a secure multi-user database. If
server-side history or multiple users are required, add authentication,
authorization and an appropriate database in a later phase.

## 5. System architecture

``` text
Trainee / Instructor
        |
        v
React + TypeScript Frontend
  - Chat and message rendering
  - Learner level and language
  - Training actions
  - Conversation UI state
        |
        | HTTP/JSON API
        v
Python + FastAPI Backend
  - Request/response validation
  - Context and prompt construction
  - Safety policy enforcement
  - Model routing
  - Error handling and logging
        |
        v
Model Inference Adapter
        |
        +------------------------+
        |                        |
        v                        v
Base Project Indus        Adapted Project Indus / DSLM
(initial integration)     (after fine-tuning/evaluation)


Separate model-development workstream:
Synthetic JSONL
      |
      v
Dataset validation and preprocessing
      |
      v
Train split only --> LoRA/PEFT fine-tuning
      |                       |
      v                       v
Validation split         Adapter checkpoint
(development only)             |
                               v
                    Final holdout evaluation
                    (test split used only here)
                               |
                               v
                    Register/select adapted model
                    in the inference adapter
```

### Architecture principles

1.  **Frontend/model separation:** The browser calls the backend; it
    never loads model weights.
2.  **Stable API contract:** The frontend should not need to change when
    the backend switches from the base model to the adapted model.
3.  **Training/inference separation:** Fine-tuning is an offline
    development process, not part of a chat request.
4.  **Configurable model routing:** Select the model through backend
    configuration or a validated model identifier.
5.  **Local-first:** Development should work on a local machine before
    any hosted deployment is considered.
6.  **Safety in depth:** Enforce scope and input/output checks in the
    backend, not only in frontend copy or controls.

## 6. Proposed repository structure

This is the recommended target structure, not a claim that these
directories already exist. Adapt it to the actual Project Indus
repository and reuse existing model/training code rather than
duplicating it.

``` text
defence-training-dslm/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── AppLayout.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   └── Header.tsx
│   │   │   ├── chat/
│   │   │   │   ├── ChatWindow.tsx
│   │   │   │   ├── MessageList.tsx
│   │   │   │   ├── MessageBubble.tsx
│   │   │   │   ├── ChatInput.tsx
│   │   │   │   └── MessageActions.tsx
│   │   │   ├── training/
│   │   │   │   ├── LearnerProfile.tsx
│   │   │   │   ├── LanguageSelector.tsx
│   │   │   │   └── TrainingActions.tsx
│   │   │   └── common/
│   │   │       ├── LoadingIndicator.tsx
│   │   │       ├── ConnectionStatus.tsx
│   │   │       └── ErrorMessage.tsx
│   │   ├── services/chatApi.ts
│   │   ├── hooks/useChat.ts
│   │   ├── hooks/useConversations.ts
│   │   ├── types/chat.ts
│   │   ├── i18n/en.ts
│   │   ├── i18n/hi.ts
│   │   ├── styles/globals.css
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/routes/chat.py
│   │   ├── api/routes/health.py
│   │   ├── schemas/chat.py
│   │   ├── services/chat_service.py
│   │   ├── services/model_service.py
│   │   ├── services/safety_service.py
│   │   └── core/config.py
│   ├── requirements.txt
│   └── .env.example
├── data/
│   └── synthetic_bilingual_defence_training_1500_complete.jsonl
├── training/
│   └── (existing/future dataset and LoRA/PEFT scripts)
├── evaluation/
│   └── (base-versus-adapted evaluation scripts and reports)
├── tests/
│   ├── frontend/
│   └── backend/
├── .gitignore
└── README.md
```

Do not commit model weights, private datasets, access tokens, local
environment files or large generated artifacts to Git unless the
repository's storage and data-handling policy explicitly permits them.

## 7. API contract

The API below is proposed. It must be implemented and tested before the
frontend can use it; these endpoints should not be treated as existing
functionality.

### 7.1 `GET /api/v1/health`

Purpose: indicate whether the backend is running.

Example response:

``` json
{
  "status": "ok",
  "service": "defence-training-dslm"
}
```

A later version may include model availability, but should not expose
filesystem paths, secrets or sensitive deployment details.

### 7.2 `POST /api/v1/chat`

Purpose: submit a learner message or training action and receive a
response.

Example request:

``` json
{
  "conversation_id": "conv_001",
  "message": "Explain underwater sound propagation to a beginner.",
  "language": "en",
  "learner_level": "beginner",
  "action": "explain_concept",
  "model": "base_indus"
}
```

Example response:

``` json
{
  "conversation_id": "conv_001",
  "message_id": "msg_002",
  "answer": "Sound travels through water as pressure waves...",
  "language": "en",
  "model": "base_indus",
  "status": "completed"
}
```

These IDs and responses are illustrative. The implementation should
define formal Pydantic schemas and decide how conversation history is
stored and passed to the model.

### 7.3 Optional future endpoints

  -------------------------------------------------------------------------
  Endpoint                              Purpose
  ------------------------------------- -----------------------------------
  `POST /api/v1/chat/stream`            Stream response tokens/events if
                                        the inference stack supports it.

  `GET /api/v1/conversations`           List server-persisted
                                        conversations.

  `GET /api/v1/conversations/{id}`      Retrieve a conversation.

  `DELETE /api/v1/conversations/{id}`   Delete a stored conversation.

  `GET /api/v1/models`                  List available model identifiers
                                        and availability.
  -------------------------------------------------------------------------

Start with health and chat. Add persistence, streaming and
model-management endpoints only when needed.

### API request rules

-   Validate `message`, `language`, `learner_level`, `action` and
    `model`.
-   Define maximum prompt length and reasonable request timeouts.
-   Use a fixed allowlist for supported action, language, learner-level
    and model identifiers.
-   Return clear HTTP error codes and a non-sensitive error message.
-   Do not trust client-supplied conversation history without
    validation.
-   Keep model-specific prompt templates and inference code inside the
    backend.
-   Configure CORS for the known frontend origin during development; do
    not use an unrestricted production policy.

## 8. Technology stack

  --------------------------------------------------------------------------
  Layer                   Planned technology      Responsibility
  ----------------------- ----------------------- --------------------------
  Frontend                React + TypeScript +    User interface and
                          Vite                    interaction state

  Styling                 Tailwind CSS or         Responsive design and
                          equivalent CSS system   theme

  Icons                   Lucide                  Consistent interface icons

  API communication       Fetch API or Axios      HTTP requests and error
                                                  handling

  Backend                 Python + FastAPI        API routes and application
                                                  logic

  Request schemas         Pydantic                Input/output validation

  Model inference         Existing Project Indus  Load/run selected model
                          inference interface     

  Fine-tuning             LoRA/PEFT               Parameter-efficient model
                                                  adaptation

  Tests                   Frontend test runner    Verify UI, API and model
                          and Python test suite   integration

  Persistence             Browser storage         Preferences/conversation
                          initially; database if  history
                          required later          
  --------------------------------------------------------------------------

The exact Project Indus loading command, dependency versions, inference
interface and GPU requirements must be confirmed from the existing
repository before they are documented as runnable commands.

## 9. Local development setup

The commands below describe the intended setup. They assume Node.js/npm
and Python are installed. Model-specific installation and launch
commands depend on the actual Project Indus repository and are
deliberately not invented here.

### 9.1 Prerequisites

-   Git
-   A supported Node.js LTS release and npm
-   A Python version compatible with the existing Project Indus
    dependencies
-   The Project Indus repository and its documented model setup
-   Sufficient memory/storage for the selected model and runtime
-   The supplied JSONL dataset

### 9.2 Create the frontend

From the project root:

``` bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
```

Add the chosen styling system and icon library when implementing the UI.
Do not scaffold a second frontend if one already exists; adapt the
current project.

Create `frontend/.env.local`:

``` dotenv
VITE_API_BASE_URL=http://localhost:8000
```

A corresponding `.env.example` should be committed with safe placeholder
values. Do not put secrets in `VITE_*` variables: frontend environment
variables are bundled into browser-accessible code.

Start the development server:

``` bash
npm run dev
```

Vite will print the local URL to open in a browser.

### 9.3 Create the backend environment

From the project root, using a supported Python installation:

``` bash
python -m venv .venv
```

Activate it on Windows PowerShell:

``` powershell
.\.venv\Scripts\Activate.ps1
```

Or on macOS/Linux:

``` bash
source .venv/bin/activate
```

Install backend dependencies after creating `backend/requirements.txt`
and aligning it with the Project Indus dependency set:

``` bash
pip install -r backend/requirements.txt
```

Start the API once `backend/app/main.py` and the application package are
implemented:

``` bash
uvicorn app.main:app --reload --app-dir backend
```

Expected local health URL:

``` text
http://localhost:8000/api/v1/health
```

Expected interactive API documentation when FastAPI's docs are enabled:

``` text
http://localhost:8000/docs
```

These commands will only work after the corresponding source files and
dependencies exist.

### 9.4 Connect the UI to the backend

1.  Start the backend.
2.  Start the frontend.
3.  Confirm the health endpoint responds.
4.  Submit a prompt from the frontend.
5.  Verify that the browser sends the expected JSON request.
6.  Verify that the backend receives it and returns the agreed response
    schema.
7.  Verify loading, timeout, network-error and invalid-input states.
8.  First use a deterministic mock model service, then connect the
    actual Project Indus inference implementation.

### 9.5 Local-first deployment

For local demonstrations, the frontend and backend may run as separate
development processes. A production-style local setup can build the
frontend into static assets and serve them through a configured web
server or backend deployment arrangement.

The model inference process may need a separate service depending on the
model runtime and hardware. Keep its address/configuration on the
backend side.

For future hosted deployment, add controlled authentication, HTTPS,
restrictive CORS, secrets management, logging policies, access controls,
resource limits and an explicit data-retention policy before exposing
the service outside a trusted environment.

## 10. Frontend implementation phases

### Phase 1 --- UI foundation

-   Reproduce the navy/cyan reference design.
-   Build the sidebar, chat panel, composer and training controls.
-   Add learner-level and language selectors.
-   Add responsive layouts and accessibility basics.

**Exit criteria:** all planned controls are visible, keyboard-usable and
connected to frontend state.

### Phase 2 --- Chat behavior with mock responses

-   Implement message state and conversation context.
-   Add New Chat and conversation switching.
-   Add copy, retry and regenerate interactions.
-   Add Markdown rendering, loading states and error handling.
-   Add bilingual UI labels.

**Exit criteria:** the application works end-to-end using deterministic
mock responses without requiring a model.

### Phase 3 --- API contract and backend integration

-   Define Pydantic request/response models.
-   Implement health and chat routes.
-   Implement `chatApi.ts` and request cancellation/timeouts where
    appropriate.
-   Validate CORS and error handling.
-   Connect the UI to FastAPI.

**Exit criteria:** prompts are sent to the backend and returned
responses are rendered correctly.

### Phase 4 --- Base Project Indus inference

-   Inspect the actual Project Indus model-loading and inference code.
-   Implement a model adapter behind `model_service.py`.
-   Pass the user's question, action, language, learner level and
    validated conversation context.
-   Handle model-loading and generation errors.
-   Test supported English/Hindi scenarios.

**Exit criteria:** the frontend receives actual base-model responses
through the API.

### Phase 5 --- Reliability, safety and testing

-   Test all training actions.
-   Test network failures, empty inputs, long prompts and backend
    unavailability.
-   Test English/Hindi display and output rendering.
-   Verify that model output is rendered safely.
-   Verify scope boundaries and clear synthetic-content notices.
-   Document reproducible local startup.

**Exit criteria:** the base-model application is reliable enough for a
controlled local demonstration.

### Phase 6 --- Fine-tuning and adapted-model integration

-   Validate the dataset and split counts.
-   Fine-tune using only the training split with LoRA/PEFT.
-   Use validation data for development decisions.
-   Evaluate the base and adapted models on the same untouched holdout
    prompts.
-   Register/configure the adapted model in the backend.
-   Test the same frontend against the adapted model.

**Exit criteria:** the model can be switched through backend
configuration and the evaluation report documents the observed
differences.

## 11. Model training and evaluation plan

This workstream is planned for a later phase; the frontend can be
developed before it is complete.

1.  **Inspect the model:** confirm Project Indus version, license/usage
    terms, tokenizer, inference method and hardware requirements.
2.  **Validate the dataset:** parse all JSONL records; verify schema,
    split labels, language/domain distribution, duplicates and malformed
    examples.
3.  **Establish a baseline:** run a fixed prompt set against the base
    model before fine-tuning.
4.  **Fine-tune:** use only the `train` split for optimization.
5.  **Develop:** use `validation` to select configuration and identify
    failure patterns.
6.  **Freeze test data:** do not use holdout-test records for training
    or iterative tuning.
7.  **Final comparison:** evaluate base and adapted models on identical
    holdout prompts and report the protocol and results.
8.  **Integrate:** load the chosen adapter/model through the backend
    inference interface.

### Evaluation dimensions

-   Instruction-following quality
-   English response quality
-   Hindi response quality
-   Bilingual terminology consistency
-   Learner-level adaptation
-   Quality and correctness of conceptual explanations
-   Quiz quality and corrective feedback
-   Unsupported claims and uncertainty handling
-   Adherence to non-operational scope
-   Latency and resource usage

Do not claim that the adapted model is better until the evaluation
results support that conclusion. The synthetic dataset may contain
errors or repetition and should be reviewed; its existence does not
establish model quality.

## 12. Safety, data handling and scope boundaries

The project is limited to generic, synthetic, non-sensitive,
non-operational technical education.

-   Do not use real or classified defence data.
-   Do not generate operational procedures or equipment-specific
    settings.
-   Do not represent synthetic responses as authoritative defence
    training material.
-   Keep scope validation and relevant safety controls in the backend.
-   Avoid logging sensitive prompts or unnecessary user data.
-   Do not expose stack traces, internal paths, credentials or model
    secrets to the browser.
-   Do not commit credentials, local environment files, model weights or
    disallowed data to version control.
-   Review the dataset and generated responses before any broader
    demonstration or use.

These controls are project requirements, not a claim that a complete
safety filter has already been implemented.

## 13. Testing and acceptance criteria

### Frontend

-   All five training actions work.
-   Learner profile and language selections update request parameters.
-   Enter sends a prompt; Shift+Enter inserts a newline.
-   Messages render correctly and remain in the current conversation.
-   Copy, retry and conversation-reset actions work.
-   Loading, empty, error and backend-offline states are understandable.
-   UI works at desktop and smaller viewport widths.
-   Unsafe HTML in model output is not executed.

### Backend

-   Health endpoint reports service availability.
-   Chat endpoint validates all required fields.
-   Unsupported action/language/model identifiers are rejected.
-   API errors use predictable response formats.
-   The model service can be replaced without changing the API contract.
-   CORS and request limits are configured for the intended environment.

### End-to-end

-   A prompt submitted in the UI reaches the backend.
-   The backend calls the configured model service.
-   The response is returned and displayed.
-   Follow-up actions preserve relevant context.
-   Base and adapted models can be evaluated using the same prompts.
-   Startup instructions work from a clean environment after
    dependencies are installed.

## 14. Known unknowns and decisions to confirm

The following cannot be confirmed from the supplied README and dataset
sample alone:

-   The exact Project Indus repository structure and model-loading API.
-   The model checkpoint, license, tokenizer and inference dependencies.
-   The target GPU and verified inference memory requirements.
-   The existing codebase's current implementation status.
-   Whether conversation persistence, authentication or multiple users
    are required.
-   Whether the optional legacy Streamlit interface must remain
    operational.
-   Whether streaming is supported by the selected inference runtime.

Resolve these items by inspecting the actual code and environment before
finalizing deployment-specific commands.

## 15. Definition of project completion

The frontend-first milestone is complete when a trainee can open the
local web app, choose English/Hindi and a learner profile, send a
question, receive a real Project Indus response through FastAPI, and use
the training actions while the application handles failures clearly.

The complete project is ready for its final demonstration when the
adapted model has also been trained and evaluated using the specified
data-split policy, the backend can select it without frontend redesign,
and the project documentation accurately reports the implementation,
limitations and evaluation results.

------------------------------------------------------------------------

## Quick reference

-   **Primary frontend:** React + TypeScript
-   **Backend:** Python + FastAPI
-   **Initial model:** Base Project Indus
-   **Later model:** LoRA/PEFT-adapted Project Indus
-   **Languages:** English and Hindi
-   **Learner levels:** Beginner, Technician, Instructor
-   **Training actions:** Explain Concept, Explain Simpler, Key Points,
    Quiz Me, Explain Wrong Answer
-   **Dataset:**
    `synthetic_bilingual_defence_training_1500_complete.jsonl`
-   **Deployment:** Local-first, deployment-ready architecture
-   **Safety boundary:** Synthetic, non-sensitive, non-operational
    technical education
