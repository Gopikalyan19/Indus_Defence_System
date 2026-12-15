import { GraduationCap } from 'lucide-react';
import type { Strings } from '../../i18n';
import {
  LANGUAGES,
  LEARNER_LEVELS,
  MODEL_MODES,
  type Language,
  type LearnerLevel,
  type ModelInfo,
  type ModelMode,
} from '../../types/chat';

interface Props {
  t: Strings;
  level: LearnerLevel;
  language: Language;
  modelMode: ModelMode;
  models: ModelInfo[];
  onLevel: (l: LearnerLevel) => void;
  onLanguage: (l: Language) => void;
  onModelMode: (m: ModelMode) => void;
}

export function LearnerProfile({ t, level, language, modelMode, models, onLevel, onLanguage, onModelMode }: Props) {
  const modeOf = (id: string) => models.find((m) => m.id === id)?.mode;

  return (
    <section className="card side-card" aria-labelledby="profile-title">
      <h2 className="card-title" id="profile-title">
        <GraduationCap size={16} aria-hidden="true" />
        {t.profile.title}
      </h2>

      <p className="field-label" id="level-label">{t.profile.learnerLevel}</p>
      <div className="option-stack" role="radiogroup" aria-labelledby="level-label">
        {LEARNER_LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={level === l}
            className={`option ${level === l ? 'selected' : ''}`}
            onClick={() => onLevel(l)}
          >
            {t.levels[l]}
          </button>
        ))}
      </div>

      <p className="field-label" id="language-label">{t.profile.language}</p>
      <div className="option-row" role="radiogroup" aria-labelledby="language-label">
        {LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={language === l}
            lang={l}
            className={`option option-center ${language === l ? 'selected' : ''}`}
            onClick={() => onLanguage(l)}
          >
            {t.languages[l]}
          </button>
        ))}
      </div>

      <p className="field-label" id="model-label">{t.profile.model}</p>
      <div className="segmented" role="radiogroup" aria-labelledby="model-label">
        {MODEL_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={modelMode === m}
            className={`segment ${modelMode === m ? 'selected' : ''}`}
            onClick={() => onModelMode(m)}
          >
            {t.models[m]}
          </button>
        ))}
      </div>
      {models.length > 0 && (
        <ul className="model-status">
          {(['dslm', 'base_indus'] as const).map((id) => {
            const mode = modeOf(id) ?? 'unavailable';
            return (
              <li key={id}>
                <span className={`mini-dot mode-${mode}`} aria-hidden="true" />
                {t.modelLong[id]}
                <span className="model-mode">{t.modelMode[mode]}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
