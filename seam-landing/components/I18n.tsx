"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { STRINGS, type Strings } from "@/lib/i18n";
import type { LanguageId } from "@/lib/prompts";

const I18nContext = createContext<Strings>(STRINGS.en);

export function I18nProvider({ language, children }: { language: LanguageId; children: ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return <I18nContext.Provider value={STRINGS[language]}>{children}</I18nContext.Provider>;
}

export function useT(): Strings {
  return useContext(I18nContext);
}
