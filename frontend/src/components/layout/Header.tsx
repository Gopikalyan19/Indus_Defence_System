import { Shield } from 'lucide-react';
import type { Strings } from '../../i18n';
import type { BackendStatus } from '../../types/chat';
import { ConnectionStatus } from '../common/ConnectionStatus';

interface Props {
  t: Strings;
  status: BackendStatus;
  onRefreshStatus: () => void;
}

export function Header({ t, status, onRefreshStatus }: Props) {
  return (
    <header className="header">
      <div className="brand">
        <div className="brand-logo" aria-hidden="true">
          <Shield size={20} strokeWidth={2} />
        </div>
        <div>
          <h1 className="brand-title">{t.brand}</h1>
          <p className="brand-sub">{t.brandSub}</p>
        </div>
      </div>
      <div className="header-badges">
        <span className="badge badge-active" title={t.badgeHints.localDemo}>
          {t.badges.localDemo}
        </span>
        <span className="badge" title={t.badgeHints.syntheticData}>
          {t.badges.syntheticData}
        </span>
        <span className="badge" title={t.badgeHints.nonOperational}>
          {t.badges.nonOperational}
        </span>
        <ConnectionStatus t={t} status={status} onRefresh={onRefreshStatus} />
      </div>
    </header>
  );
}
