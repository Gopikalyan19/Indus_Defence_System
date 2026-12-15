"use client";

import { useEffect, useRef } from "react";
import { PROMPT_LIBRARY, type Prompt } from "@/lib/prompts";
import { useT } from "./I18n";
import { CloseIcon } from "./icons";

type PromptLibraryDialogProps = {
  open: boolean;
  onClose: () => void;
  onSelect: (prompt: Prompt) => void;
};

export function PromptLibraryDialog({ open, onClose, onSelect }: PromptLibraryDialogProps) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="prompt-library-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100%-32px)] max-w-lg rounded-xl border border-line bg-canvas p-0 text-ink shadow-menu open:animate-fade-up max-sm:mb-0 max-sm:mt-auto max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3.5 sm:px-5 sm:py-4">
        <h2 id="prompt-library-title" className="text-heading font-semibold">
          {t.prompts.library}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.modal.close(t.prompts.library)}
          className="focus-ring flex h-7 w-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-chip-hover hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="max-h-[70dvh] overflow-y-auto overscroll-contain px-4 py-4 sm:max-h-[60vh] sm:px-5">
        {PROMPT_LIBRARY.map((category) => (
          <section key={category.id} aria-labelledby={`library-${category.id}`} className="mb-5 last:mb-0">
            <h3
              id={`library-${category.id}`}
              className="mb-2 eyebrow"
            >
              {t.prompts.categories[category.id] ?? category.title}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {category.prompts.map((prompt) => (
                <li key={prompt.id}>
                  <button
                    type="button"
                    onClick={() => onSelect({ ...prompt, ...t.prompts.items[prompt.id] })}
                    className="focus-ring w-full rounded-lg border border-line px-3 py-2.5 text-left transition-colors duration-150 hover:border-line-strong hover:bg-chip-hover"
                  >
                    <span className="block text-ui font-medium text-ink">{t.prompts.items[prompt.id]?.label ?? prompt.label}</span>
                    <span className="mt-0.5 block text-caption text-ink-muted">{t.prompts.items[prompt.id]?.text ?? prompt.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  );
}
