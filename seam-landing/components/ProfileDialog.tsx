"use client";

import { useEffect, useState } from "react";
import { TRAINING_ACTIONS, type TrainingActionId } from "@/lib/prompts";
import { useT } from "./I18n";
import { Modal } from "./Modal";

export type SessionStats = {
  startedAt: number;
  questions: number;
  actions: Partial<Record<TrainingActionId, number>>;
  quizAnswered: number;
  quizCorrect: number;
};

export function emptyStats(): SessionStats {
  return { startedAt: Date.now(), questions: 0, actions: {}, quizAnswered: 0, quizCorrect: 0 };
}

type ProfileDialogProps = {
  open: boolean;
  onClose: () => void;
  displayName: string;
  onRename: (name: string) => void;
  levelLabel: string;
  languageName: string;
  stats: SessionStats;
  onEndSession: () => void;
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2.5">
      <p className="text-caption text-ink-muted">{label}</p>
      <p className="mt-0.5 text-heading font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

export function ProfileDialog({
  open,
  onClose,
  displayName,
  onRename,
  levelLabel,
  languageName,
  stats,
  onEndSession,
}: ProfileDialogProps) {
  const t = useT();
  const [name, setName] = useState(displayName);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (open) {
      setName(displayName);
      setConfirmEnd(false);
    }
  }, [open, displayName]);

  const commitName = () => {
    if (name.trim() && name.trim() !== displayName) onRename(name);
    else setName(displayName);
  };

  const minutes = Math.max(1, Math.round((Date.now() - stats.startedAt) / 60_000));
  const usedActions = TRAINING_ACTIONS.filter((action) => stats.actions[action.id]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.profile.title}
      description={`${levelLabel} · ${languageName}`}
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              if (!confirmEnd) {
                setConfirmEnd(true);
                return;
              }
              onEndSession();
              onClose();
            }}
            className={`focus-ring h-8 rounded-lg px-3.5 text-ui font-medium transition-colors ${
              confirmEnd ? "bg-alert text-canvas hover:bg-alert/90" : "text-alert hover:bg-chip-hover"
            }`}
          >
            {confirmEnd ? t.sidebar.confirmEnd : t.sidebar.endSession}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring h-8 rounded-lg bg-ink px-3.5 text-ui font-medium text-canvas transition-colors hover:bg-ink-body"
          >
            {t.profile.done}
          </button>
        </>
      }
    >
      <label htmlFor="display-name" className="eyebrow mb-1.5 block">
        {t.profile.displayName}
      </label>
      <input
        id="display-name"
        value={name}
        maxLength={40}
        onChange={(event) => setName(event.target.value)}
        onBlur={commitName}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitName();
          }
        }}
        className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-base text-ink outline-none transition-colors focus:border-ink sm:text-ui"
      />

      <p className="eyebrow mb-2 mt-5">{t.profile.session}</p>
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t.profile.questions} value={String(stats.questions)} />
        <Stat
          label={t.profile.quizScore}
          value={stats.quizAnswered ? `${stats.quizCorrect}/${stats.quizAnswered}` : "–"}
        />
        <Stat label={t.profile.minutes} value={String(minutes)} />
      </div>

      <p className="eyebrow mb-2 mt-5">{t.profile.actionsUsed}</p>
      {usedActions.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
          {usedActions.map((action) => (
            <li key={action.id} className="flex items-center justify-between px-3 py-2 text-ui">
              <span className="text-ink-body">{t.actions.items[action.id].label}</span>
              <span className="font-mono text-caption tabular-nums text-ink-muted">{stats.actions[action.id]}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-ink-muted">{t.profile.noActions}</p>
      )}

      {confirmEnd && (
        <p role="alert" className="mt-4 text-caption text-alert">
          {t.profile.endWarning}
        </p>
      )}
    </Modal>
  );
}
