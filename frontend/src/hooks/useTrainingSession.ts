import { useCallback, useRef, useState } from 'react';
import { ApiError, sendChat } from '../services/chatApi';
import type {
  ApiErrorShape,
  HistoryMessage,
  Language,
  LearnerLevel,
  ModelId,
  ModelMode,
  ModelResult,
  TrainingAction,
  Turn,
} from '../types/chat';

const MAX_HISTORY = 8;

export interface AskParams {
  question: string;
  action: TrainingAction;
  level: LearnerLevel;
  language: Language;
  modelMode: ModelMode;
  learnerAnswer?: string;
  quizQuestion?: string;
}

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function targetsFor(mode: ModelMode): ModelId[] {
  return mode === 'compare' ? ['dslm', 'base_indus'] : [mode];
}

function toErrorShape(e: unknown): ApiErrorShape {
  if (e instanceof ApiError) return e.toShape();
  const maybe = e as Partial<ApiErrorShape> | undefined;
  if (maybe?.kind === 'cancelled') return { kind: 'cancelled', code: 'cancelled', message: 'Request stopped.' };
  return { kind: 'server', code: 'unknown', message: e instanceof Error ? e.message : 'Unknown error' };
}

/** Conversation context from earlier completed turns (first model's answer). */
function buildHistory(turns: Turn[]): HistoryMessage[] {
  const out: HistoryMessage[] = [];
  for (const t of turns) {
    const done = t.results.find((r) => r.status === 'completed' && r.response);
    if (!done?.response) continue;
    const user = t.learnerAnswer ? `${t.question}\n(My answer: ${t.learnerAnswer})` : t.question;
    out.push({ role: 'user', content: user }, { role: 'assistant', content: done.response.answer });
  }
  return out.slice(-MAX_HISTORY);
}

export function useTrainingSession() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const conversationId = useRef(newId('conv'));
  const controllers = useRef(new Map<string, AbortController>());

  const commit = useCallback((updater: (prev: Turn[]) => Turn[]) => {
    turnsRef.current = updater(turnsRef.current);
    setTurns(turnsRef.current);
  }, []);

  const setResult = useCallback(
    (turnId: string, model: ModelId, result: ModelResult) =>
      commit((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, results: t.results.map((r) => (r.model === model ? result : r)) } : t,
        ),
      ),
    [commit],
  );

  const run = useCallback(
    async (turn: Turn, model: ModelId) => {
      const key = `${turn.id}:${model}`;
      controllers.current.get(key)?.abort();
      const controller = new AbortController();
      controllers.current.set(key, controller);
      setResult(turn.id, model, { model, status: 'pending' });
      try {
        const response = await sendChat(
          {
            conversation_id: conversationId.current,
            message: turn.question,
            language: turn.language,
            ui_language: turn.language,
            learner_level: turn.level,
            action: turn.action,
            model,
            history: turn.history,
            learner_answer: turn.learnerAnswer,
            quiz_question: turn.quizQuestion,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setResult(turn.id, model, { model, status: response.status, response });
      } catch (e) {
        const error = toErrorShape(e);
        setResult(turn.id, model, { model, status: error.kind === 'cancelled' ? 'cancelled' : 'error', error });
      } finally {
        if (controllers.current.get(key) === controller) controllers.current.delete(key);
      }
    },
    [setResult],
  );

  const ask = useCallback(
    (p: AskParams) => {
      const turn: Turn = {
        id: newId('turn'),
        question: p.question,
        action: p.action,
        level: p.level,
        language: p.language,
        learnerAnswer: p.learnerAnswer,
        quizQuestion: p.quizQuestion,
        history: buildHistory(turnsRef.current),
        results: targetsFor(p.modelMode).map((model) => ({ model, status: 'pending' })),
        createdAt: Date.now(),
      };
      commit((prev) => [...prev, turn]);
      turn.results.forEach((r) => run(turn, r.model));
    },
    [commit, run],
  );

  /** Re-send one model's request for a turn (used by both Retry and Regenerate). */
  const rerun = useCallback(
    (turnId: string, model: ModelId) => {
      const turn = turnsRef.current.find((t) => t.id === turnId);
      if (turn) run(turn, model);
    },
    [run],
  );

  const stop = useCallback(() => {
    controllers.current.forEach((c) => c.abort());
    controllers.current.clear();
  }, []);

  const reset = useCallback(() => {
    stop();
    conversationId.current = newId('conv');
    commit(() => []);
  }, [commit, stop]);

  const busy = turns.some((t) => t.results.some((r) => r.status === 'pending'));
  // The topic follow-up actions act on: the latest question that wasn't a learner answer.
  const lastTopic = [...turns].reverse().find((t) => t.action !== 'explain_wrong_answer')?.question ?? turns.at(-1)?.question;

  return { turns, busy, lastTopic, ask, rerun, stop, reset };
}
