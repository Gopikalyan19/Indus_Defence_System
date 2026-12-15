import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { Strings } from '../../i18n';
import type { Quiz } from '../../types/chat';

interface Props {
  t: Strings;
  quiz: Quiz;
  lang: string;
  onExplainWrong: (answer: string, question: string) => void;
}

export function QuizBlock({ t, quiz, lang, onExplainWrong }: Props) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const correct = picked === quiz.correct_index;

  return (
    <div className="quiz" lang={lang}>
      <p className="quiz-title">
        <HelpCircle size={15} aria-hidden="true" />
        {t.quiz.title}
      </p>
      <p className="quiz-question">{quiz.question}</p>
      <div className="quiz-options" role="radiogroup" aria-label={quiz.question}>
        {quiz.options.map((opt, i) => {
          let cls = 'quiz-option';
          if (answered && i === quiz.correct_index) cls += ' is-correct';
          else if (answered && i === picked) cls += ' is-wrong';
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={picked === i}
              className={cls}
              disabled={answered}
              onClick={() => setPicked(i)}
            >
              <span className="quiz-letter">{String.fromCharCode(65 + i)}</span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>

      {answered && (
        <div className={`quiz-feedback ${correct ? 'ok' : 'bad'}`} role="status">
          {correct ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
          <div>
            <strong>{correct ? t.quiz.correct : t.quiz.incorrect}</strong> {quiz.explanation}
            <div className="quiz-actions">
              {!correct && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onExplainWrong(quiz.options[picked], quiz.question)}
                >
                  {t.quiz.explainWrong}
                </button>
              )}
              <button type="button" className="btn-ghost" onClick={() => setPicked(null)}>
                {t.quiz.tryAgain}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
