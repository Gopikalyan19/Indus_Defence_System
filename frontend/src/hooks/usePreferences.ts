import { useEffect, useState } from 'react';
import {
  LANGUAGES,
  LEARNER_LEVELS,
  MODEL_MODES,
  type Language,
  type LearnerLevel,
  type ModelMode,
} from '../types/chat';

const KEY = 'dslm.preferences.v1';

interface Preferences {
  level: LearnerLevel;
  language: Language;
  modelMode: ModelMode;
}

const DEFAULTS: Preferences = { level: 'beginner', language: 'en', modelMode: 'dslm' };

function load(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Preferences>;
    return {
      level: LEARNER_LEVELS.includes(raw.level as LearnerLevel) ? (raw.level as LearnerLevel) : DEFAULTS.level,
      language: LANGUAGES.includes(raw.language as Language) ? (raw.language as Language) : DEFAULTS.language,
      modelMode: MODEL_MODES.includes(raw.modelMode as ModelMode) ? (raw.modelMode as ModelMode) : DEFAULTS.modelMode,
    };
  } catch {
    return DEFAULTS;
  }
}

/** Learner level, language and model choice, remembered in this browser. */
export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable — preferences just won't persist */
    }
  }, [prefs]);

  return {
    ...prefs,
    setLevel: (level: LearnerLevel) => setPrefs((p) => ({ ...p, level })),
    setLanguage: (language: Language) => setPrefs((p) => ({ ...p, language })),
    setModelMode: (modelMode: ModelMode) => setPrefs((p) => ({ ...p, modelMode })),
  };
}
