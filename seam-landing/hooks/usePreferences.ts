"use client";

import { useCallback, useEffect, useState } from "react";
import type { LearnerLevelId } from "@/lib/api";
import type { LanguageChoice } from "@/lib/prompts";

export type ThemePreference = "system" | "light" | "dark";

export type Preferences = {
  theme: ThemePreference;
  levelId: LearnerLevelId;
  language: LanguageChoice;
  enterToSend: boolean;
  displayName: string;
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  levelId: "beginner",
  language: "en",
  enterToSend: true,
  displayName: "Trainee",
};

const STORAGE_KEY = "dslm.preferences";

type StoredPreferences = Partial<Preferences> & { uiLanguage?: LanguageChoice };

function readStored(): StoredPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredPreferences) : {};
  } catch {
    return {};
  }
}

function sanitize(value: StoredPreferences): Preferences {
  return {
    theme: value.theme === "light" || value.theme === "dark" ? value.theme : "system",
    levelId: ["beginner", "technician", "instructor"].includes(value.levelId as string)
      ? (value.levelId as LearnerLevelId)
      : DEFAULT_PREFERENCES.levelId,
    // One language drives the interface and the answers; an older separate interface setting of Hindi still wins.
    language: value.language === "bho" ? "bho" : value.language === "hi" || value.uiLanguage === "hi" ? "hi" : "en",
    enterToSend: typeof value.enterToSend === "boolean" ? value.enterToSend : DEFAULT_PREFERENCES.enterToSend,
    displayName:
      typeof value.displayName === "string" && value.displayName.trim()
        ? value.displayName.trim().slice(0, 40)
        : DEFAULT_PREFERENCES.displayName,
  };
}

export function usePreferences() {
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setPreferences(sanitize(readStored()));
    setLoaded(true);
  }, []);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPreferences((current) => {
      const next = sanitize({ ...current, ...patch });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  return { preferences, loaded, update, reset };
}
