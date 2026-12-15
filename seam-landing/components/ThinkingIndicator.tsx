"use client";

import { useEffect, useState } from "react";
import type { Strings } from "@/lib/i18n";
import type { TrainingActionId } from "@/lib/prompts";
import { useT } from "./I18n";

const WORD_INTERVAL_MS = 1400;
const SHOW_ELAPSED_AFTER_S = 8;
const SLOW_AFTER_S = 45;

function buildSequence(actionId: TrainingActionId | null, t: Strings): string[] {
  const shuffled = [...t.thinking.words];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return [actionId ? t.actions.items[actionId].thinking : t.thinking.first, ...shuffled];
}

export function ThinkingIndicator({ actionId }: { actionId: TrainingActionId | null }) {
  const t = useT();
  const [sequence, setSequence] = useState(() => buildSequence(actionId, t));
  const [started] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    setSequence(buildSequence(actionId, t));
  }, [actionId, t]);

  useEffect(() => {
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [started]);

  const word = sequence[Math.floor((elapsed * 1000) / WORD_INTERVAL_MS) % sequence.length];

  return (
    <div role="status">
      <span className="sr-only">{t.thinking.srLabel}</span>
      <div className="flex h-7 items-center gap-2">
        <span
          key={word}
          aria-hidden="true"
          className="animate-think-text bg-[linear-gradient(90deg,rgb(var(--ink-muted))_0%,rgb(var(--ink-muted))_35%,rgb(var(--ink-strong))_50%,rgb(var(--ink-muted))_65%,rgb(var(--ink-muted))_100%)] bg-[length:250%_100%] bg-clip-text text-body font-medium text-transparent"
        >
          {word}…
        </span>
        {elapsed >= SHOW_ELAPSED_AFTER_S && (
          <span aria-hidden="true" className="animate-fade-up font-mono text-2xs tabular-nums text-ink-muted">
            {t.thinking.elapsed(elapsed)}
          </span>
        )}
      </div>
      {elapsed >= SLOW_AFTER_S && <p className="mt-0.5 animate-fade-up text-caption text-ink-muted">{t.thinking.slow}</p>}
    </div>
  );
}
