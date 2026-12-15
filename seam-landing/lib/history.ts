export type ChatSummary = {
  id: string;
  title: string;
  updatedAt: number;
};

export type StoredChat<T> = ChatSummary & { session: T };

const HISTORY_KEY = "dslm.history";
const MAX_CHATS = 30;

export function loadHistory<T>(): StoredChat<T>[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as StoredChat<T>[];
    return Array.isArray(parsed) ? parsed.filter((chat) => chat && typeof chat.id === "string") : [];
  } catch {
    return [];
  }
}

function persist<T>(chats: StoredChat<T>[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(chats.slice(0, MAX_CHATS)));
  } catch {}
}

export function upsertChat<T>(chat: StoredChat<T>): StoredChat<T>[] {
  const next = [chat, ...loadHistory<T>().filter((item) => item.id !== chat.id)].slice(0, MAX_CHATS);
  persist(next);
  return next;
}

export function deleteChat<T>(id: string): StoredChat<T>[] {
  const next = loadHistory<T>().filter((item) => item.id !== id);
  persist(next);
  return next;
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {}
}

export function restoreHistory(raw: string | null) {
  try {
    if (raw) localStorage.setItem(HISTORY_KEY, raw);
  } catch {}
}

export function readRawHistory(): string | null {
  try {
    return localStorage.getItem(HISTORY_KEY);
  } catch {
    return null;
  }
}

export function chatTitle(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
}
