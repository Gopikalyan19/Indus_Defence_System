"use client";

import type { Quiz } from "@/lib/api";
import { useT } from "./I18n";

type QuizCardProps = {
  quiz: Quiz;
  selected: number | null;
  correct: boolean | null;
  disabled: boolean;
  onSelect: (index: number) => void;
};

export function QuizCard({ quiz, selected, correct, disabled, onSelect }: QuizCardProps) {
  const t = useT();
  const answered = selected !== null;

  return (
    <div className="mt-3 rounded-xl border border-line p-3 sm:p-4">
      <p className="text-body font-medium text-ink">{quiz.question}</p>
      <ul className="mt-3 flex flex-col gap-1.5" role="list">
        {quiz.options.map((option, index) => {
          const letter = String.fromCharCode(65 + index);
          const isSelected = selected === index;
          const isKnownCorrect = answered && quiz.correct_index === index;
          const tone = isSelected
            ? correct === true
              ? "border-success bg-success/5"
              : correct === false
                ? "border-alert bg-alert/5"
                : "border-ink bg-chip-hover"
            : isKnownCorrect
              ? "border-success/60"
              : "border-line hover:border-line-strong hover:bg-chip-hover";
          return (
            <li key={index}>
              <button
                type="button"
                disabled={answered || disabled}
                aria-pressed={isSelected}
                onClick={() => onSelect(index)}
                className={`focus-ring flex w-full items-start gap-3 rounded-lg border px-3 py-2 text-left transition-colors duration-150 disabled:cursor-default ${tone}`}
              >
                <span className="mt-px font-mono text-caption text-ink-muted">{letter}</span>
                <span className="text-ui text-ink-body">{option}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {answered && correct !== null && (
        <p className={`mt-2.5 text-caption font-medium ${correct ? "text-success" : "text-alert"}`}>
          {correct ? t.quiz.correct : t.quiz.incorrect}
          {quiz.explanation && <span className="font-normal text-ink-muted"> — {quiz.explanation}</span>}
        </p>
      )}
      {!answered && <p className="mt-2.5 text-caption text-ink-muted">{t.quiz.choose}</p>}
    </div>
  );
}
