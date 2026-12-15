"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApiStatus } from "@/hooks/useApiStatus";
import { usePreferences, type Preferences, type ThemePreference } from "@/hooks/usePreferences";
import { useTheme } from "@/hooks/useTheme";
import type { LearnerLevelId } from "@/lib/api";
import { clearHistory, loadHistory, readRawHistory, restoreHistory } from "@/lib/history";
import { APP_NAME, STRINGS } from "@/lib/i18n";
import { contentLanguage, LEARNER_LEVELS, LEVEL_PREVIEWS, type LanguageChoice } from "@/lib/prompts";
import { BrandLogo } from "./BrandLogo";
import { I18nProvider } from "./I18n";
import { MonitorIcon, MoonIcon, RetryIcon, SunIcon } from "./icons";
import { LanguageToggle } from "./LanguageToggle";
import { Toast, useToast } from "./Toast";

const SESSION_KEY = "dslm.session";

const SECTION_IDS = ["appearance", "learning", "language", "profile", "connection", "shortcuts", "data"] as const;
type SectionId = (typeof SECTION_IDS)[number];

const THEME_OPTIONS: { id: ThemePreference; icon: typeof SunIcon }[] = [
  { id: "light", icon: SunIcon },
  { id: "dark", icon: MoonIcon },
  { id: "system", icon: MonitorIcon },
];

const PREVIEW_PALETTES = {
  light: { bg: "#FFFFFF", rail: "#F3F3F2", line: "#E6E6E4", ink: "#141414", soft: "#D6D6D3" },
  dark: { bg: "#1A1A1A", rail: "#111111", line: "#303030", ink: "#EDEDED", soft: "#3D3D3D" },
};

function ThemePreview({ mode }: { mode: "light" | "dark" }) {
  const palette = PREVIEW_PALETTES[mode];
  return (
    <div className="flex h-full w-full" style={{ background: palette.rail }}>
      <div className="flex w-[22%] flex-col gap-1 p-1.5">
        <span className="h-1.5 w-3 rounded-sm" style={{ background: "#E31837" }} />
        {[0, 1, 2].map((item) => (
          <span key={item} className="h-1 rounded-full" style={{ background: palette.soft }} />
        ))}
      </div>
      <div
        className="my-1 mr-1 flex flex-1 flex-col items-center justify-center gap-1 rounded"
        style={{ background: palette.bg, border: `1px solid ${palette.line}` }}
      >
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: palette.ink }} />
        <span className="h-1 w-1/3 rounded-full" style={{ background: palette.soft }} />
        <span className="mt-1.5 h-2.5 w-3/4 rounded" style={{ background: palette.rail, border: `1px solid ${palette.line}` }} />
      </div>
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line rounded-xl border border-line bg-canvas">{children}</div>;
}

function Row({ label, hint, labelId, children }: { label: string; hint?: ReactNode; labelId?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p id={labelId} className="text-ui font-medium text-ink">
          {label}
        </p>
        {hint && <p className="mt-0.5 text-caption text-ink-muted">{hint}</p>}
      </div>
      <div className="shrink-0 self-start sm:self-auto">{children}</div>
    </div>
  );
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 lg:scroll-mt-20">
      <h2 id={`${id}-title`} className="text-heading font-semibold text-ink">
        {title}
      </h2>
      <p className="mb-3 mt-0.5 text-caption text-ink-muted">{description}</p>
      {children}
    </section>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line bg-composer px-1.5 font-mono text-2xs text-ink-body shadow-chip">
      {children}
    </kbd>
  );
}

export function SettingsPage() {
  const router = useRouter();
  const { preferences, loaded, update, reset } = usePreferences();
  useTheme(preferences.theme, loaded);
  const language = contentLanguage(preferences.language);
  const t = STRINGS[language];
  const api = useApiStatus();
  const { toast, show, dismiss } = useToast();
  const [name, setName] = useState(preferences.displayName);
  const [activeSection, setActiveSection] = useState<SectionId>(SECTION_IDS[0]);
  const [confirming, setConfirming] = useState<"conversation" | "history" | "preferences" | null>(null);
  const [hasConversation, setHasConversation] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [modKey, setModKey] = useState("Ctrl");
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setName(preferences.displayName);
  }, [preferences.displayName]);

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setModKey("⌘");
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as { messages?: unknown[] } | null;
      setHasConversation(Boolean(saved?.messages?.length));
    } catch {
      setHasConversation(false);
    }
    setHistoryCount(loadHistory().length);
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === "Escape" && !["INPUT", "TEXTAREA"].includes(target.tagName)) router.push("/");
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [router]);

  useEffect(() => {
    const lastSection = SECTION_IDS[SECTION_IDS.length - 1];
    const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const observer = new IntersectionObserver(
      (entries) => {
        if (atBottom()) {
          setActiveSection(lastSection);
          return;
        }
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.id as SectionId);
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    SECTION_IDS.forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    const handleScroll = () => {
      if (atBottom()) setActiveSection(lastSection);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>(`[data-section="${activeSection}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeSection]);

  const change = (patch: Partial<Preferences>, message = t.settings.saved) => {
    update(patch);
    show(message);
  };

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== preferences.displayName) change({ displayName: trimmed }, t.settings.nameToast);
    else setName(preferences.displayName);
  };

  const resetPreferences = () => {
    const previous = preferences;
    reset();
    setConfirming(null);
    show(STRINGS[contentLanguage(previous.language)].settings.prefsReset, {
      label: STRINGS[contentLanguage(previous.language)].settings.undo,
      run: () => update(previous),
    });
  };

  const clearConversation = () => {
    let previous: string | null = null;
    try {
      previous = sessionStorage.getItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    setHasConversation(false);
    setConfirming(null);
    show(t.settings.chatCleared, {
      label: t.settings.undo,
      run: () => {
        try {
          if (previous) sessionStorage.setItem(SESSION_KEY, previous);
          setHasConversation(Boolean(previous));
        } catch {}
      },
    });
  };

  const clearAllHistory = () => {
    const previous = readRawHistory();
    const count = historyCount;
    clearHistory();
    setHistoryCount(0);
    setConfirming(null);
    show(t.settings.historyCleared, {
      label: t.settings.undo,
      run: () => {
        restoreHistory(previous);
        setHistoryCount(count);
      },
    });
  };

  const level = LEARNER_LEVELS.find((item) => item.id === preferences.levelId) ?? LEARNER_LEVELS[0];
  const levelCopy = t.levels.items[level.id];
  const preview = LEVEL_PREVIEWS[level.id]?.[language] ?? "";
  const checkedText = api.checkedAt
    ? api.checkedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    : "—";

  const dangerButton = (kind: "conversation" | "history" | "preferences", label: string, run: () => void, disabled = false) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => (confirming === kind ? run() : setConfirming(kind))}
      onBlur={() => setConfirming((current) => (current === kind ? null : current))}
      className={`focus-ring h-8 rounded-lg px-3 text-ui font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        confirming === kind ? "bg-alert text-canvas hover:bg-alert/90" : "border border-line text-alert hover:bg-chip-hover"
      }`}
    >
      {confirming === kind ? t.settings.confirm : label}
    </button>
  );

  const shortcuts = [
    { keys: ["/"], label: t.settings.shortcuts.focus },
    { keys: ["/"], label: t.settings.shortcuts.slash },
    { keys: preferences.enterToSend ? ["Enter"] : [modKey, "Enter"], label: t.settings.shortcuts.send },
    { keys: preferences.enterToSend ? ["Shift", "Enter"] : ["Enter"], label: t.settings.shortcuts.newline },
    { keys: ["Esc"], label: t.settings.shortcuts.escape },
    { keys: [modKey, "B"], label: t.settings.shortcuts.sidebar },
  ];

  return (
    <I18nProvider language={language}>
      <div className="min-h-dvh bg-rail">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
            <Link
              href="/"
              className="focus-ring -ml-2 inline-flex h-9 items-center gap-2 rounded-lg px-2 text-ui font-medium text-ink-body transition-colors hover:bg-chip-hover hover:text-ink"
            >
              <span aria-hidden="true" className="text-ink-muted">
                ←
              </span>
              {t.settings.back}
              <span className="hidden sm:[@media(hover:hover)]:inline">
                <Kbd>Esc</Kbd>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <BrandLogo className="h-4 w-4" />
              <span className="hidden text-ui font-semibold tracking-[-0.015em] text-ink-strong sm:inline">{APP_NAME}</span>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-5xl px-4 pb-[max(5rem,env(safe-area-inset-bottom))] pt-8 sm:px-6 sm:pt-10 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-12">
          <div className="lg:col-span-2">
            <h1 className="text-title-sm font-semibold text-ink-strong sm:text-title">{t.settings.title}</h1>
            <p className="mt-1.5 text-body text-ink-muted">{t.settings.intro}</p>
          </div>

          <nav
            ref={navRef}
            aria-label={t.settings.title}
            className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-4 mt-6 overflow-x-auto border-b border-line bg-rail/90 px-4 backdrop-blur [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:top-20 lg:mx-0 lg:mt-8 lg:self-start lg:overflow-visible lg:border-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none"
          >
            <ul className="flex gap-1 py-2 lg:flex-col lg:py-0">
              {SECTION_IDS.map((id) => {
                const active = activeSection === id;
                return (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      data-section={id}
                      aria-current={active ? "true" : undefined}
                      onClick={() => setActiveSection(id)}
                      className={`focus-ring flex h-8 items-center whitespace-nowrap rounded-lg px-3 text-ui font-medium transition-colors duration-150 ${
                        active ? "bg-rail-active text-ink-strong" : "text-ink-muted hover:bg-rail-hover hover:text-ink"
                      }`}
                    >
                      {t.settings.sections[id]}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <main className="mt-6 flex min-w-0 flex-col gap-10 lg:mt-8">
            <Section id="appearance" title={t.settings.sections.appearance} description={t.settings.appearanceHint}>
              <div role="radiogroup" aria-label={t.settings.sections.appearance} className="grid grid-cols-3 gap-2 sm:gap-3">
                {THEME_OPTIONS.map(({ id, icon: ThemeIcon }) => {
                  const checked = preferences.theme === id;
                  const label = t.settings.themes[id];
                  return (
                    <label
                      key={id}
                      className={`group cursor-pointer rounded-xl border bg-canvas p-1.5 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus sm:p-2 ${
                        checked ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong"
                      }`}
                    >
                      <input
                        type="radio"
                        name="theme"
                        value={id}
                        checked={checked}
                        onChange={() => change({ theme: id }, t.settings.themeToast(label))}
                        className="sr-only"
                      />
                      <span className="block aspect-[16/10] overflow-hidden rounded-lg border border-line">
                        {id === "system" ? (
                          <span className="relative block h-full w-full">
                            <span className="absolute inset-0">
                              <ThemePreview mode="light" />
                            </span>
                            <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                              <ThemePreview mode="dark" />
                            </span>
                          </span>
                        ) : (
                          <ThemePreview mode={id} />
                        )}
                      </span>
                      <span
                        className={`mt-2 flex items-center justify-center gap-1.5 text-ui font-medium ${
                          checked ? "text-ink" : "text-ink-muted group-hover:text-ink"
                        }`}
                      >
                        <ThemeIcon width={14} height={14} />
                        {label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </Section>

            <Section id="learning" title={t.settings.sections.learning} description={t.settings.learningHint}>
              <fieldset>
                <legend className="sr-only">{t.levels.label}</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {LEARNER_LEVELS.map((option) => {
                    const checked = preferences.levelId === option.id;
                    const copy = t.levels.items[option.id];
                    return (
                      <label
                        key={option.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-canvas px-3 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                          checked ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="learner-level"
                          value={option.id}
                          checked={checked}
                          onChange={() => change({ levelId: option.id as LearnerLevelId }, t.settings.levelToast(copy.label))}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                        />
                        <span>
                          <span className="block text-ui font-medium text-ink">{copy.label}</span>
                          <span className="block text-caption text-ink-muted">{copy.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <figure className="mt-3 rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-3.5">
                <figcaption className="eyebrow mb-1.5">
                  {t.settings.exampleStyle} · {levelCopy.label} · {t.languages[language]}
                </figcaption>
                <blockquote lang={language} className="text-body text-ink-body">
                  {preview}
                </blockquote>
                <p className="mt-2 text-2xs text-ink-muted">{t.settings.illustrative}</p>
              </figure>

              <div className="mt-3">
                <Card>
                  <Row
                    label={t.settings.sendWithEnter}
                    labelId="enter-to-send-label"
                    hint={
                      preferences.enterToSend ? (
                        <>
                          <Kbd>Shift</Kbd> + <Kbd>Enter</Kbd> {t.settings.shiftNewLine}
                        </>
                      ) : (
                        <>
                          <Kbd>{modKey}</Kbd> + <Kbd>Enter</Kbd> {t.settings.modSends} <Kbd>Enter</Kbd> {t.settings.enterNewLine}
                        </>
                      )
                    }
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={preferences.enterToSend}
                      aria-labelledby="enter-to-send-label"
                      onClick={() => change({ enterToSend: !preferences.enterToSend })}
                      className={`focus-ring relative h-6 w-10 rounded-full transition-colors duration-150 ${
                        preferences.enterToSend ? "bg-ink" : "bg-ink-subtle"
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-canvas shadow-chip transition-transform duration-150 ${
                          preferences.enterToSend ? "translate-x-4" : ""
                        }`}
                      />
                    </button>
                  </Row>
                </Card>
              </div>
            </Section>

            <Section id="language" title={t.settings.sections.language} description={t.settings.languageHint}>
              <Card>
                <Row
                  label={t.languages.answerLanguage}
                  hint={preferences.language === "bho" ? t.languages.bhojpuriNote : t.settings.languageRowHint}
                >
                  <LanguageToggle
                    value={preferences.language}
                    onChange={(choice: LanguageChoice) =>
                      change({ language: choice }, STRINGS[contentLanguage(choice)].settings.languageToast(STRINGS[contentLanguage(choice)].languages[choice]))
                    }
                  />
                </Row>
              </Card>
            </Section>

            <Section id="profile" title={t.settings.sections.profile} description={t.settings.profileHint}>
              <Card>
                <div className="flex items-center gap-4 px-4 py-4">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-composer text-heading font-semibold text-ink ring-1 ring-line"
                  >
                    {(name.trim() || preferences.displayName).charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <label htmlFor="settings-display-name" className="text-ui font-medium text-ink">
                      {t.profile.displayName}
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        id="settings-display-name"
                        value={name}
                        maxLength={40}
                        onChange={(event) => setName(event.target.value)}
                        onBlur={commitName}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitName();
                          }
                          if (event.key === "Escape") {
                            setName(preferences.displayName);
                            (event.target as HTMLInputElement).blur();
                          }
                        }}
                        aria-describedby="display-name-hint"
                        className="h-9 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-base text-ink outline-none transition-colors focus:border-ink sm:max-w-xs sm:text-ui"
                      />
                      <span className="font-mono text-2xs tabular-nums text-ink-muted">{name.length}/40</span>
                    </div>
                    <p id="display-name-hint" className="mt-1 text-caption text-ink-muted">
                      {t.settings.nameHint}
                    </p>
                  </div>
                </div>
              </Card>
            </Section>

            <Section id="connection" title={t.settings.sections.connection} description={t.settings.connectionHint}>
              <Card>
                <Row
                  label={t.status.long[api.status]}
                  hint={
                    <>
                      {t.status.lastChecked(checkedText)}
                      {api.status === "online" && api.latencyMs !== null && ` · ${api.latencyMs} ms`}
                      {api.status === "offline" && ` · ${t.settings.startBackend}`}
                    </>
                  }
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full ${
                        api.status === "online" ? "bg-success" : api.status === "offline" ? "bg-alert" : "animate-pulse bg-ink-subtle"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={api.check}
                      disabled={api.checking}
                      className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-ui font-medium text-ink-body transition-colors hover:bg-chip-hover disabled:opacity-60"
                    >
                      <RetryIcon width={13} height={13} className={api.checking ? "animate-spin" : ""} />
                      {api.checking ? t.settings.checking : t.settings.checkNow}
                    </button>
                  </div>
                </Row>
              </Card>
            </Section>

            <Section id="shortcuts" title={t.settings.shortcutsTitle} description={t.settings.shortcutsHint}>
              <Card>
                {shortcuts.map(({ keys, label }) => (
                  <div key={label} className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <span className="text-ui text-ink-body">{label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {keys.map((key, index) => (
                        <span key={key} className="flex items-center gap-1">
                          {index > 0 && <span className="text-2xs text-ink-muted">+</span>}
                          <Kbd>{key}</Kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </Card>
            </Section>

            <Section id="data" title={t.settings.sections.data} description={t.settings.dataHint}>
              <Card>
                <Row label={t.settings.clearChat} hint={hasConversation ? t.settings.clearChatHint : t.settings.noChat}>
                  {dangerButton("conversation", t.settings.clear, clearConversation, !hasConversation)}
                </Row>
                <Row
                  label={t.settings.clearHistory}
                  hint={historyCount ? t.settings.clearHistoryHint(historyCount) : t.settings.noHistory}
                >
                  {dangerButton("history", t.settings.clear, clearAllHistory, !historyCount)}
                </Row>
                <Row label={t.settings.resetPrefs} hint={t.settings.resetPrefsHint}>
                  {dangerButton("preferences", t.settings.reset, resetPreferences)}
                </Row>
              </Card>
            </Section>
          </main>
        </div>

        <Toast toast={toast} onDismiss={dismiss} />
      </div>
    </I18nProvider>
  );
}
