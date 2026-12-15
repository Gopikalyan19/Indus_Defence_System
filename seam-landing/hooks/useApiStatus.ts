"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ApiStatus = "checking" | "online" | "offline";
export type ModelMode = "live" | "mock" | "unavailable" | null;

const POLL_MS = 15_000;
const TIMEOUT_MS = 5_000;

export function useApiStatus() {
  const [status, setStatus] = useState<ApiStatus>("checking");
  const [checking, setChecking] = useState(true);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [modelMode, setModelMode] = useState<ModelMode>(null);
  const inFlight = useRef<AbortController | null>(null);

  const check = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const started = performance.now();
    setChecking(true);

    let online = false;
    try {
      if (navigator.onLine) {
        const response = await fetch("/api/v1/health", { cache: "no-store", signal: controller.signal });
        const body: unknown = response.ok ? await response.json() : null;
        online = typeof body === "object" && body !== null && (body as { status?: unknown }).status === "ok";
      }
    } catch {
      online = false;
    } finally {
      clearTimeout(timeout);
    }

    const healthLatency = Math.round(performance.now() - started);
    let mode: ModelMode = null;
    if (online) {
      try {
        const response = await fetch("/api/v1/models", { cache: "no-store", signal: controller.signal });
        const models: unknown = response.ok ? await response.json() : null;
        const dslm = Array.isArray(models) ? (models as { id?: string; mode?: string }[]).find((model) => model.id === "dslm") : undefined;
        if (dslm?.mode === "live" || dslm?.mode === "mock" || dslm?.mode === "unavailable") mode = dslm.mode;
      } catch {
        mode = null;
      }
    }

    if (inFlight.current !== controller) return;
    inFlight.current = null;
    setStatus(online ? "online" : "offline");
    setLatencyMs(online ? healthLatency : null);
    setModelMode(mode);
    setCheckedAt(new Date());
    setChecking(false);
  }, []);

  useEffect(() => {
    check();
    const interval = setInterval(() => {
      if (!document.hidden) check();
    }, POLL_MS);
    const handleVisible = () => {
      if (!document.hidden) check();
    };
    const handleOffline = () => {
      inFlight.current?.abort();
      inFlight.current = null;
      setStatus("offline");
      setLatencyMs(null);
      setCheckedAt(new Date());
      setChecking(false);
    };
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("online", check);
    window.addEventListener("offline", handleOffline);
    return () => {
      clearInterval(interval);
      inFlight.current?.abort();
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", handleOffline);
    };
  }, [check]);

  return { status, checking, latencyMs, checkedAt, modelMode, check };
}
