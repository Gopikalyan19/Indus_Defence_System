export type Language = 'en' | 'hi';
export type LearnerLevel = 'beginner' | 'technician' | 'instructor';
export type TrainingAction =
  | 'explain_concept'
  | 'explain_simpler'
  | 'key_points'
  | 'quiz_me'
  | 'explain_wrong_answer';
export type ModelId = 'base_indus' | 'dslm';
/** UI-only: which model(s) a question is sent to. */
export type ModelMode = ModelId | 'compare';

export const LEARNER_LEVELS: LearnerLevel[] = ['beginner', 'technician', 'instructor'];
export const LANGUAGES: Language[] = ['en', 'hi'];
export const TRAINING_ACTIONS: TrainingAction[] = [
  'explain_concept',
  'explain_simpler',
  'key_points',
  'quiz_me',
  'explain_wrong_answer',
];
export const MODEL_MODES: ModelMode[] = ['dslm', 'base_indus', 'compare'];

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  conversation_id: string;
  message: string;
  language: Language;
  ui_language: Language;
  learner_level: LearnerLevel;
  action: TrainingAction;
  model: ModelId;
  history: HistoryMessage[];
  learner_answer?: string;
  quiz_question?: string;
}

export interface Quiz {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface ChatResponse {
  conversation_id: string;
  message_id: string;
  answer: string;
  language: Language;
  model: ModelId;
  action: TrainingAction;
  status: 'completed' | 'refused';
  mock: boolean;
  quiz: Quiz | null;
  latency_ms: number;
}

export interface ModelInfo {
  id: ModelId;
  label: string;
  configured: boolean;
  mode: 'live' | 'mock' | 'unavailable';
}

export type ErrorKind = 'network' | 'timeout' | 'server' | 'validation' | 'cancelled';

export interface ApiErrorShape {
  kind: ErrorKind;
  code: string;
  message: string;
}

export type ResultStatus = 'pending' | 'completed' | 'refused' | 'error' | 'cancelled';

export interface ModelResult {
  model: ModelId;
  status: ResultStatus;
  response?: ChatResponse;
  error?: ApiErrorShape;
}

/** One question/answer exchange shown in the response panel. */
export interface Turn {
  id: string;
  question: string;
  action: TrainingAction;
  level: LearnerLevel;
  language: Language;
  learnerAnswer?: string;
  quizQuestion?: string;
  /** Conversation context sent with this turn (kept so Retry/Regenerate resend the same context). */
  history: HistoryMessage[];
  results: ModelResult[];
  createdAt: number;
}

export type BackendStatus = 'checking' | 'online' | 'offline' | 'mock';
