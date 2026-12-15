"use client";

import { useEffect } from "react";
import { DARK_QUERY, THEME_COLORS } from "@/lib/theme";
import type { ThemePreference } from "./usePreferences";


function apply(preference: ThemePreference) {
  const resolved = preference === "system" ? (window.matchMedia(DARK_QUERY).matches ? "dark" : "light") : preference;
  document.documentElement.dataset.theme = resolved;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = THEME_COLORS[resolved];
  });
}

export function useTheme(preference: ThemePreference, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    apply(preference);
    if (preference !== "system") return;
    const query = window.matchMedia(DARK_QUERY);
    const handleChange = () => apply("system");
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, [preference, enabled]);
}
