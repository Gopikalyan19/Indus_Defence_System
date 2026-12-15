"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "./I18n";
import { CloseIcon } from "./icons";

type ModalProps = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

export function Modal({ open, title, description, onClose, children, footer }: ModalProps) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100%-32px)] max-w-md rounded-xl border border-line bg-canvas p-0 text-ink shadow-menu open:animate-fade-up max-sm:mb-0 max-sm:mt-auto max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-5 sm:py-4">
        <div>
          <h2 id={titleId} className="text-heading font-semibold">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-caption text-ink-muted">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.modal.close(title)}
          className="focus-ring -mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-chip-hover hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="max-h-[70dvh] overflow-y-auto overscroll-contain px-4 py-4 sm:max-h-[60vh] sm:px-5">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-line px-4 py-3 sm:px-5">{footer}</div>}
    </dialog>
  );
}
