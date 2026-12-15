import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { QuestionComposer } from './components/chat/QuestionComposer';
import { ResponsePanel } from './components/chat/ResponsePanel';
import { Header } from './components/layout/Header';
import { LearnerProfile } from './components/training/LearnerProfile';
import { TrainingActions } from './components/training/TrainingActions';
import { useBackendStatus } from './hooks/useBackendStatus';
import { usePreferences } from './hooks/usePreferences';
import { useTrainingSession } from './hooks/useTrainingSession';
import { getStrings } from './i18n';
import type { Language, TrainingAction, Turn } from './types/chat';

export default function App() {
  const prefs = usePreferences();
  const backend = useBackendStatus();
  const session = useTrainingSession();
  const t = useMemo(() => getStrings(prefs.language), [prefs.language]);

  const [input, setInput] = useState(() => getStrings(prefs.language).composer.defaultQuestion);
  const [action, setAction] = useState<TrainingAction>('explain_concept');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    document.documentElement.lang = prefs.language;
  }, [prefs.language]);

  const defaults = [getStrings('en').composer.defaultQuestion, getStrings('hi').composer.defaultQuestion];

  const changeLanguage = (lang: Language) => {
    // Swap the sample question to the new language if it hasn't been edited.
    if (defaults.includes(input)) setInput(getStrings(lang).composer.defaultQuestion);
    prefs.setLanguage(lang);
  };

  const selectAction = (a: TrainingAction) => {
    setAction(a);
    setError(null);
    if (a === 'explain_wrong_answer') {
      // The composer now takes the learner's answer, not the question.
      if (input === session.lastTopic || defaults.includes(input)) setInput('');
      inputRef.current?.focus();
    }
  };

  const base = { level: prefs.level, language: prefs.language, modelMode: prefs.modelMode };

  const handleAsk = () => {
    if (session.busy) return;
    const text = input.trim();
    const topic = session.lastTopic;

    if (action === 'explain_wrong_answer') {
      if (!text) return setError(t.composer.emptyError);
      session.ask({ ...base, action, question: topic ?? text, learnerAnswer: text });
      // Back to normal questions so the next entry isn't treated as an answer.
      setInput('');
      setAction('explain_concept');
    } else if (text) {
      session.ask({ ...base, action, question: text });
    } else if (topic && action !== 'explain_concept') {
      // Follow-up actions with an empty box act on the current topic.
      session.ask({ ...base, action, question: topic });
    } else {
      return setError(t.composer.emptyError);
    }
    setError(null);
  };

  const handleFollowUp = (a: TrainingAction, turn: Turn) => {
    if (a === 'explain_wrong_answer') return selectAction(a);
    setAction(a);
    const topic = turn.action === 'explain_wrong_answer' ? (session.lastTopic ?? turn.question) : turn.question;
    session.ask({ ...base, action: a, question: topic });
  };

  const handleExplainWrong = (answer: string, question: string, turn: Turn) => {
    session.ask({ ...base, action: 'explain_wrong_answer', question: turn.question, learnerAnswer: answer, quizQuestion: question });
  };

  const handleReset = () => {
    session.reset();
    setInput(t.composer.defaultQuestion);
    setAction('explain_concept');
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app">
      <Header t={t} status={backend.status} onRefreshStatus={backend.refresh} />

      <div className="layout">
        <aside className="sidebar">
          <LearnerProfile
            t={t}
            level={prefs.level}
            language={prefs.language}
            modelMode={prefs.modelMode}
            models={backend.models}
            onLevel={prefs.setLevel}
            onLanguage={changeLanguage}
            onModelMode={prefs.setModelMode}
          />
          <TrainingActions t={t} action={action} onAction={selectAction} />
        </aside>

        <main className="main">
          <div className="hero">
            <p className="eyebrow">{t.hero.eyebrow}</p>
            <h2 className="hero-title">{t.hero.title}</h2>
            <p className="hero-sub">{t.hero.subtitle}</p>
          </div>

          <QuestionComposer
            ref={inputRef}
            t={t}
            value={input}
            onChange={(v) => {
              setInput(v);
              if (error) setError(null);
            }}
            level={prefs.level}
            language={prefs.language}
            action={action}
            modelMode={prefs.modelMode}
            busy={session.busy}
            error={error}
            onAsk={handleAsk}
            onStop={session.stop}
          />

          <ResponsePanel
            t={t}
            turns={session.turns}
            busy={session.busy}
            onRerun={session.rerun}
            onFollowUp={handleFollowUp}
            onExplainWrong={handleExplainWrong}
          />

          <footer className="footer">
            <span>{t.footer.notice}</span>
            <button type="button" className="reset-btn" onClick={handleReset}>
              <RotateCcw size={14} aria-hidden="true" />
              {t.footer.reset}
            </button>
          </footer>
        </main>
      </div>
    </div>
  );
}
