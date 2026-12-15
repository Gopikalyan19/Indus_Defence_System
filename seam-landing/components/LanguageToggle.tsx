"use client";

import { useRef, type KeyboardEvent } from "react";
import { LANGUAGES, type LanguageChoice } from "@/lib/prompts";
import { useT } from "./I18n";

type LanguageToggleProps = {
  value: LanguageChoice;
  onChange: (language: LanguageChoice) => void;
  label?: string;
};

export function LanguageToggle({ value, onChange, label }: LanguageToggleProps) {
  const t = useT();
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const current = LANGUAGES.findIndex((language) => language.id === value);
    const step = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const next = (current + step + LANGUAGES.length) % LANGUAGES.length;
    onChange(LANGUAGES[next].id);
    buttonRefs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label ?? t.languages.answerLanguage}
      onKeyDown={handleKeyDown}
      className="inline-flex h-8 items-center rounded-lg bg-chip-active/60 p-0.5"
    >
      {LANGUAGES.map((language, index) => {
        const checked = language.id === value;
        return (
          <button
            key={language.id}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={t.languages[language.id]}
            title={language.id === "bho" ? t.languages.bhojpuriNote : undefined}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(language.id)}
            className={`focus-ring h-7 min-w-8 whitespace-nowrap rounded-md px-2 text-caption font-medium transition-colors duration-150 ${
              checked ? "bg-canvas text-ink shadow-chip" : "text-ink-muted hover:text-ink"
            }`}
          >
            {language.label}
          </button>
        );
      })}
    </div>
  );
}
