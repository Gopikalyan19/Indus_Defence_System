import type { Strings } from '../../i18n';
import { API_BASE_URL } from '../../services/chatApi';
import type { BackendStatus } from '../../types/chat';

interface Props {
  t: Strings;
  status: BackendStatus;
  onRefresh: () => void;
}

export function ConnectionStatus({ t, status, onRefresh }: Props) {
  return (
    <button
      type="button"
      className={`status-pill status-${status}`}
      onClick={onRefresh}
      title={`${API_BASE_URL} — click to re-check`}
      aria-live="polite"
    >
      <span className="status-dot" aria-hidden="true" />
      {t.status[status]}
    </button>
  );
}
