"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ToastMessage = {
  id: number;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function useToast(durationMs = 4000) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback(
    (text: string, action?: { label: string; run: () => void }) => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: nextId.current++, text, actionLabel: action?.label, onAction: action?.run });
      timer.current = setTimeout(() => setToast(null), action ? durationMs + 2000 : durationMs);
    },
    [durationMs],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { toast, show, dismiss };
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
    >
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex animate-fade-up items-center gap-3 rounded-xl bg-ink py-2 pl-4 pr-2 text-ui text-canvas shadow-menu"
        >
          <span>{toast.text}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                onDismiss();
              }}
              className="focus-ring rounded-md px-2 py-1 font-semibold underline-offset-2 hover:underline"
            >
              {toast.actionLabel}
            </button>
          )}
          {!toast.actionLabel && <span className="w-2" aria-hidden="true" />}
        </div>
      )}
    </div>
  );
}
