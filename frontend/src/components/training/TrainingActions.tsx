import { BookOpen } from 'lucide-react';
import type { Strings } from '../../i18n';
import { TRAINING_ACTIONS, type TrainingAction } from '../../types/chat';

interface Props {
  t: Strings;
  action: TrainingAction;
  onAction: (a: TrainingAction) => void;
}

export function TrainingActions({ t, action, onAction }: Props) {
  return (
    <section className="card side-card" aria-labelledby="actions-title">
      <h2 className="card-title" id="actions-title">
        <BookOpen size={16} aria-hidden="true" />
        {t.actionsTitle}
      </h2>
      <div className="option-stack" role="radiogroup" aria-labelledby="actions-title">
        {TRAINING_ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={action === a}
            className={`option option-sm ${action === a ? 'selected' : ''}`}
            onClick={() => onAction(a)}
          >
            {t.actions[a]}
          </button>
        ))}
      </div>
    </section>
  );
}
