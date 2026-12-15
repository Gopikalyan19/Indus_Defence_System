import { Check, Copy, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { Strings } from '../../i18n';

interface Props {
  t: Strings;
  text: string;
  onRegenerate: () => void;
  disabled?: boolean;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts (e.g. a LAN IP at a booth).
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function MessageActions({ t, text, onRegenerate, disabled }: Props) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    if (await copyText(text)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="message-actions">
      <button type="button" className="btn-ghost" onClick={onCopy}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {copied ? t.response.copied : t.response.copy}
      </button>
      <button type="button" className="btn-ghost" onClick={onRegenerate} disabled={disabled}>
        <RefreshCw size={14} aria-hidden="true" />
        {t.response.regenerate}
      </button>
    </div>
  );
}
