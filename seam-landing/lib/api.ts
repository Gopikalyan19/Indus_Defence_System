import type { LanguageId, TrainingActionId } from "./prompts";

export type LearnerLevelId = "beginner" | "technician" | "instructor";
export type ChatAction = TrainingActionId | "check_answer";

export type HistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatRequest = {
  conversation_id: string;
  message: string;
  language: LanguageId;
  ui_language: LanguageId;
  learner_level: LearnerLevelId;
  action: ChatAction;
  model: "dslm";
  history: HistoryMessage[];
  learner_answer?: string;
  quiz_question?: string;
  answer_correct?: boolean;
};

export type Quiz = {
  question: string;
  options: string[];
  correct_index: number | null;
  explanation: string;
};

export type ChatResponse = {
  conversation_id: string;
  message_id: string;
  answer: string;
  language: LanguageId;
  action: ChatAction;
  status: "completed" | "refused";
  mock: boolean;
  quiz: Quiz | null;
  answer_correct?: boolean | null;
  history_text?: string | null;
  cached?: boolean;
  cached_at?: string | null;
  cached_prompt?: string | null;
  latency_ms: number;
};

export type ApiErrorKind = "network" | "timeout" | "server" | "validation" | "cancelled";

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

const REQUEST_TIMEOUT_MS = 60_000;

export async function sendChat(body: ChatRequest, signal: AbortSignal): Promise<ChatResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal.addEventListener("abort", forwardAbort);

  let response: Response;
  try {
    response = await fetch("/api/v1/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    if (timedOut) throw new ApiError("timeout", "The request timed out. Try again.");
    if (signal.aborted) throw new ApiError("cancelled", "Stopped.");
    throw new ApiError("network", "Can't reach the DSLM API. Check that the backend is running.");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", forwardAbort);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    const detail = error?.message;
    const code = error?.code;
    if (response.status === 422) throw new ApiError("validation", detail ?? "The request was rejected.", code);
    if (response.status === 504) throw new ApiError("timeout", detail ?? "The model took too long to answer.", code);
    if (response.status >= 500 && !detail) {
      throw new ApiError("network", "Can't reach the DSLM API. Check that the backend is running.");
    }
    throw new ApiError("server", detail ?? "The server returned an error.", code);
  }

  return payload as ChatResponse;
}

export function newConversationId(): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `web_${random}`.slice(0, 64);
}
