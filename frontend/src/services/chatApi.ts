import type { ApiErrorShape, ChatRequest, ChatResponse, ErrorKind, ModelInfo } from '../types/chat';
import { mockChat, mockModels } from './mockApi';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const TIMEOUT_MS = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS) || 60_000;

export class ApiError extends Error implements ApiErrorShape {
  kind: ErrorKind;
  code: string;

  constructor(kind: ErrorKind, code: string, message: string) {
    super(message);
    this.kind = kind;
    this.code = code;
  }

  toShape(): ApiErrorShape {
    return { kind: this.kind, code: this.code, message: this.message };
  }
}

async function request<T>(path: string, init: RequestInit = {}, signal?: AbortSignal, timeoutMs = TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
      signal: controller.signal,
    });
  } catch {
    if (timedOut) throw new ApiError('timeout', 'timeout', 'The request timed out.');
    if (signal?.aborted) throw new ApiError('cancelled', 'cancelled', 'Request stopped.');
    throw new ApiError('network', 'network', 'Cannot reach the backend.');
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON body */
  }

  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
    const kind: ErrorKind = res.status === 422 ? 'validation' : res.status === 504 ? 'timeout' : 'server';
    throw new ApiError(kind, err?.code || `http_${res.status}`, err?.message || `HTTP ${res.status}`);
  }
  return body as T;
}

export function sendChat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
  if (USE_MOCK) return mockChat(req, signal);
  return request<ChatResponse>('/api/v1/chat', { method: 'POST', body: JSON.stringify(req) }, signal);
}

export async function checkHealth(): Promise<boolean> {
  if (USE_MOCK) return true;
  try {
    const res = await request<{ status: string }>('/api/v1/health', {}, undefined, 5_000);
    return res.status === 'ok';
  } catch {
    return false;
  }
}

export async function fetchModels(): Promise<ModelInfo[]> {
  if (USE_MOCK) return mockModels();
  return request<ModelInfo[]>('/api/v1/models', {}, undefined, 5_000);
}
