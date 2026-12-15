import { Bot, Sparkles, User } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { Strings } from '../../i18n';
import type { ModelId, ModelResult, TrainingAction, Turn } from '../../types/chat';
import { ErrorMessage } from '../common/ErrorMessage';
import { LoadingIndicator } from '../common/LoadingIndicator';
import { Markdown } from './Markdown';
import { MessageActions } from './MessageActions';
import { QuizBlock } from './QuizBlock';

const FOLLOW_UPS: TrainingAction[] = ['explain_simpler', 'key_points', 'quiz_me', 'explain_wrong_answer'];

interface Props {
  t: Strings;
  turns: Turn[];
  busy: boolean;
  onRerun: (turnId: string, model: ModelId) => void;
  onFollowUp: (action: TrainingAction, turn: Turn) => void;
  onExplainWrong: (answer: string, question: string, turn: Turn) => void;
}

export function ResponsePanel({ t, turns, busy, onRerun, onFollowUp, onExplainWrong }: Props) {
  const lastRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    lastRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [turns.length]);

  if (turns.length === 0) {
    return (
      <section className="response-empty" aria-live="polite">
        <p>
          {t.response.placeholderBefore} <strong>{t.composer.ask}</strong> {t.response.placeholderAfter}
        </p>
      </section>
    );
  }

  return (
    <section className="response-list" aria-live="polite">
      {turns.map((turn, i) => {
        const isLast = i === turns.length - 1;
        return (
          <article key={turn.id} className="turn" ref={isLast ? lastRef : undefined}>
            <header className="turn-question">
              <span className="avatar avatar-user" aria-hidden="true">
                <User size={14} />
              </span>
              <div className="turn-question-body">
                <div className="turn-meta">
                  <span className="turn-who">{t.response.you}</span>
                  <span className="chip chip-xs">{t.actions[turn.action]}</span>
                  <span className="chip chip-xs">{t.levels[turn.level]}</span>
                  <span className="chip chip-xs">{t.languages[turn.language]}</span>
                </div>
                {turn.learnerAnswer ? (
                  <>
                    {turn.quizQuestion && <p className="turn-sub" lang={turn.language}>{turn.quizQuestion}</p>}
                    <p className="turn-text" lang={turn.language}>
                      <span className="muted">{t.response.learnerAnswer}: </span>“{turn.learnerAnswer}”
                    </p>
                  </>
                ) : (
                  <p className="turn-text" lang={turn.language}>{turn.question}</p>
                )}
              </div>
            </header>

            <div className={`turn-results ${turn.results.length > 1 ? 'compare' : ''}`}>
              {turn.results.map((r) => (
                <ResultCard
                  key={r.model}
                  t={t}
                  result={r}
                  turn={turn}
                  showLabel={turn.results.length > 1}
                  onRerun={() => onRerun(turn.id, r.model)}
                  onExplainWrong={(a, q) => onExplainWrong(a, q, turn)}
                />
              ))}
            </div>

            {isLast && turn.results.some((r) => r.status === 'completed') && (
              <div className="follow-ups">
                <span className="muted">{t.response.followUp}</span>
                {FOLLOW_UPS.map((a) => (
                  <button key={a} type="button" className="chip chip-btn" disabled={busy} onClick={() => onFollowUp(a, turn)}>
                    {t.actions[a]}
                  </button>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

interface ResultProps {
  t: Strings;
  result: ModelResult;
  turn: Turn;
  showLabel: boolean;
  onRerun: () => void;
  onExplainWrong: (answer: string, question: string) => void;
}

function ResultCard({ t, result, turn, showLabel, onRerun, onExplainWrong }: ResultProps) {
  const res = result.response;
  return (
    <div className={`result-card status-${result.status}`}>
      <div className="result-head">
        <span className="avatar avatar-bot" aria-hidden="true">
          {result.model === 'dslm' ? <Sparkles size={14} /> : <Bot size={14} />}
        </span>
        <span className="result-model">{showLabel ? t.modelLong[result.model] : t.models[result.model]}</span>
        {res?.mock && (
          <span className="tag tag-mock" title={t.response.mockHint}>
            {t.response.mock}
          </span>
        )}
        {result.status === 'refused' && <span className="tag tag-warn">{t.response.refused}</span>}
        {res && res.latency_ms > 0 && (
          <span className="result-latency">{t.response.latency.replace('{ms}', String(res.latency_ms))}</span>
        )}
      </div>

      {result.status === 'pending' && <LoadingIndicator label={t.response.thinking} />}

      {(result.status === 'error' || result.status === 'cancelled') && result.error && (
        <ErrorMessage t={t} error={result.error} onRetry={onRerun} />
      )}

      {res && (result.status === 'completed' || result.status === 'refused') && (
        <>
          <Markdown text={res.answer} lang={res.language} />
          {res.quiz && res.quiz.options.length > 1 && (
            <QuizBlock key={res.message_id} t={t} quiz={res.quiz} lang={turn.language} onExplainWrong={onExplainWrong} />
          )}
          <MessageActions t={t} text={res.answer} onRegenerate={onRerun} />
        </>
      )}
    </div>
  );
}
