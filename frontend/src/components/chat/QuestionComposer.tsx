import { ArrowRight, MessageSquareText, Square } from 'lucide-react';
import { forwardRef, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import type { Strings } from '../../i18n';
import type { Language, LearnerLevel, ModelMode, TrainingAction } from '../../types/chat';

interface Props {
  t: Strings;
  value: string;
  onChange: (v: string) => void;
  level: LearnerLevel;
  language: Language;
  action: TrainingAction;
  modelMode: ModelMode;
  busy: boolean;
  error: string | null;
  onAsk: () => void;
  onStop: () => void;
}

export const QuestionComposer = forwardRef<HTMLTextAreaElement, Props>(function QuestionComposer(
  { t, value, onChange, level, language, action, modelMode, busy, error, onAsk, onStop },
  ref,
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  const wrongAnswer = action === 'explain_wrong_answer';

  // Auto-grow the textarea with its content.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!busy) onAsk();
    }
  };

  return (
    <section className="card composer" aria-labelledby="composer-title">
      <h2 className="card-title" id="composer-title">
        <MessageSquareText size={16} aria-hidden="true" />
        {t.composer.title}
      </h2>

      <textarea
        ref={(el) => {
          innerRef.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        className={`composer-input ${error ? 'has-error' : ''}`}
        rows={1}
        value={value}
        lang={language}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={wrongAnswer ? t.composer.wrongAnswerPlaceholder : t.composer.placeholder}
        aria-label={t.composer.title}
        aria-invalid={!!error}
        aria-describedby="composer-hint"
        maxLength={2000}
      />
      {error ? (
        <p className="composer-error" role="alert">{error}</p>
      ) : (
        <p className="composer-hint" id="composer-hint">
          {wrongAnswer ? t.composer.wrongAnswerHint : t.composer.keyHint}
        </p>
      )}

      <div className="composer-footer">
        <div className="chips" aria-label="Current training settings">
          <span className="chip chip-on">{t.levels[level]}</span>
          <span className="chip chip-on">{t.languages[language]}</span>
          <span className="chip">{t.actions[action]}</span>
          {modelMode !== 'dslm' && <span className="chip">{t.models[modelMode]}</span>}
        </div>
        {busy ? (
          <button type="button" className="btn-primary btn-stop" onClick={onStop}>
            <Square size={14} aria-hidden="true" />
            {t.composer.stop}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={onAsk}>
            {t.composer.ask}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
});
