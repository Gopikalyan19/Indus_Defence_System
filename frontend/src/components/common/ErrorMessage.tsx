import { AlertTriangle, RotateCw } from 'lucide-react';
import type { Strings } from '../../i18n';
import type { ApiErrorShape } from '../../types/chat';

interface Props {
  t: Strings;
  error: ApiErrorShape;
  onRetry: () => void;
}

export function ErrorMessage({ t, error, onRetry }: Props) {
  const summary = t.errors[error.kind];
  const detail = error.kind === 'server' || error.kind === 'validation' ? error.message : null;
  return (
    <div className={`error-box ${error.kind === 'cancelled' ? 'error-muted' : ''}`} role="alert">
      <AlertTriangle size={16} aria-hidden="true" />
      <div className="error-text">
        <strong>{summary}</strong>
        {detail && <span className="error-detail">{detail}</span>}
      </div>
      <button type="button" className="btn-ghost" onClick={onRetry}>
        <RotateCw size={14} aria-hidden="true" />
        {t.response.retry}
      </button>
    </div>
  );
}
