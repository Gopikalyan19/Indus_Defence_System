import { useCallback, useEffect, useState } from 'react';
import { checkHealth, fetchModels, USE_MOCK } from '../services/chatApi';
import type { BackendStatus, ModelInfo } from '../types/chat';

const POLL_MS = 15_000;

/** Polls the health endpoint and fetches per-model availability. */
export function useBackendStatus() {
  const [status, setStatus] = useState<BackendStatus>(USE_MOCK ? 'mock' : 'checking');
  const [models, setModels] = useState<ModelInfo[]>([]);

  const refresh = useCallback(async () => {
    const ok = await checkHealth();
    setStatus(USE_MOCK ? 'mock' : ok ? 'online' : 'offline');
    if (ok) {
      try {
        setModels(await fetchModels());
      } catch {
        /* keep the last known list */
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  return { status, models, refresh };
}
