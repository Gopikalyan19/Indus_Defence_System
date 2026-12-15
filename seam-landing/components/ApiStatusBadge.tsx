"use client";

import type { ApiStatus, ModelMode } from "@/hooks/useApiStatus";
import { useT } from "./I18n";

const DOT_CLASS: Record<ApiStatus, string> = {
  checking: "bg-ink-subtle",
  online: "bg-success",
  offline: "bg-alert",
};

type ApiStatusBadgeProps = {
  status: ApiStatus;
  checking: boolean;
  latencyMs: number | null;
  checkedAt: Date | null;
  onCheck: () => void;
  compact?: boolean;
  modelMode?: ModelMode;
};

export function ApiStatusBadge({ status, checking, latencyMs, checkedAt, onCheck, compact = false, modelMode = null }: ApiStatusBadgeProps) {
  const t = useT();
  const mock = status === "online" && modelMode === "mock";
  const label = mock ? t.status.mockLong : t.status.long[status];
  const shortLabel = mock ? t.status.mockShort : t.status.short[status];
  const checkedText = checkedAt
    ? t.status.lastChecked(checkedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }))
    : t.status.notChecked;
  const detail = status === "online" && latencyMs !== null ? `${latencyMs} ms` : null;

  return (
    <button
      type="button"
      onClick={onCheck}
      disabled={checking && status === "checking"}
      title={`${label}. ${mock ? `${t.status.mockHint} ` : ""}${checkedText}. ${t.status.checkAgain}`}
      aria-label={`${label}${detail ? `, ${detail}` : ""}. ${mock ? `${t.status.mockHint} ` : ""}${checkedText}. ${t.status.checkAgain}`}
      className={
        compact
          ? "focus-ring group inline-flex h-10 items-center rounded-full px-1"
          : "focus-ring inline-flex h-8 items-center gap-2 rounded-full border border-line bg-canvas/80 px-3 text-caption font-medium text-ink-body shadow-chip backdrop-blur transition-colors duration-150 hover:border-line-strong hover:bg-chip-hover"
      }
    >
      {compact ? (
        <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-chip-active/70 px-2.5 text-2xs font-medium text-ink-body transition-colors group-hover:bg-chip-active group-active:bg-line">
          <StatusDot status={status} checking={checking} mock={mock} />
          {shortLabel}
        </span>
      ) : (
        <>
          <StatusDot status={status} checking={checking} mock={mock} />
          <span>{label}</span>
          {detail && <span className="hidden font-mono text-2xs font-normal text-ink-muted lg:inline">{detail}</span>}
        </>
      )}
    </button>
  );
}

function StatusDot({ status, checking, mock = false }: { status: ApiStatus; checking: boolean; mock?: boolean }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      {status === "online" && !checking && !mock && (
        <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-40 [animation-duration:2.4s]" />
      )}
      <span
        className={`relative h-2 w-2 rounded-full transition-colors duration-300 ${mock ? "bg-focus" : DOT_CLASS[status]} ${
          checking ? "animate-pulse" : ""
        }`}
      />
    </span>
  );
}
