"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  ApiError,
  newConversationId,
  sendChat,
  type ApiErrorKind,
  type ChatAction,
  type ChatRequest,
  type HistoryMessage,
  type LearnerLevelId,
  type Quiz,
} from "@/lib/api";
import { chatTitle, deleteChat, loadHistory, upsertChat, type ChatSummary } from "@/lib/history";
import { APP_NAME, STRINGS } from "@/lib/i18n";
import {
  contentLanguage,
  COUNTER_THRESHOLD,
  FEATURED_PROMPTS,
  LEARNER_LEVELS,
  MAX_PROMPT_LENGTH,
  TRAINING_ACTIONS,
  type LanguageId,
  type Prompt,
  type TrainingActionId,
} from "@/lib/prompts";
import { useApiStatus } from "@/hooks/useApiStatus";
import { usePreferences } from "@/hooks/usePreferences";
import { useTheme } from "@/hooks/useTheme";
import { ApiStatusBadge } from "./ApiStatusBadge";
import { ACTION_ICONS } from "./actionIcons";
import { BrandLogo } from "./BrandLogo";
import { I18nProvider } from "./I18n";
import {
  ArrowUpIcon,
  BookIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  MenuIcon,
  PencilIcon,
  RetryIcon,
  StopIcon,
  ThumbDownIcon,
  ThumbUpIcon,
} from "./icons";
import { LanguageToggle } from "./LanguageToggle";
import { OptionSelect } from "./OptionSelect";
import { emptyStats, ProfileDialog, type SessionStats } from "./ProfileDialog";
import { PromptLibraryDialog } from "./PromptLibraryDialog";
import { QuizCard } from "./QuizCard";
import { RichText } from "./RichText";
import { SlashMenu, slashOptionId, type SlashItem } from "./SlashMenu";
import { Sidebar } from "./Sidebar";
import { ThinkingIndicator } from "./ThinkingIndicator";

type ReplyStatus = "pending" | "completed" | "refused" | "error" | "cancelled";
type Feedback = "up" | "down";

type UserMessage = {
  id: number;
  role: "user";
  text: string;
  fromQuiz?: boolean;
};

type AssistantMessage = {
  id: number;
  role: "assistant";
  status: ReplyStatus;
  text: string;
  actionId: TrainingActionId | null;
  levelId: LearnerLevelId;
  language: LanguageId;
  request: ChatRequest;
  quizMessageId?: number;
  historyText?: string;
  quiz?: Quiz | null;
  quizSelected?: number | null;
  quizCorrect?: boolean | null;
  mock?: boolean;
  cached?: boolean;
  cachedAt?: string | null;
  cachedPrompt?: string | null;
  errorKind?: ApiErrorKind;
  errorDetail?: string;
  errorCode?: string;
  feedback?: Feedback;
};

type Message = UserMessage | AssistantMessage;

type DispatchOptions = {
  action: ChatAction;
  learnerAnswer?: string;
  quizQuestion?: string;
  answerCorrect?: boolean;
  quizMessageId?: number;
  fromQuiz?: boolean;
};

type SavedSession = {
  conversationId: string;
  messages: Message[];
  actionId: TrainingActionId | null;
  stats: SessionStats;
  draft: string;
};

const MAX_HISTORY = 20;
const FOLLOW_UPS: TrainingActionId[] = ["explain_simpler", "key_points", "quiz_me", "explain_wrong_answer"];
const SLASH_MENU_ID = "slash-menu";
const SESSION_KEY = "dslm.session";

const CHIP_CLASS =
  "focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-ui font-medium text-ink-body transition-colors duration-150";
const ICON_BUTTON =
  "focus-ring flex h-7 w-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-chip-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";

function buildHistory(messages: Message[]): HistoryMessage[] {
  const history: HistoryMessage[] = [];
  messages.forEach((message, index) => {
    if (message.role === "user") {
      const reply = messages[index + 1];
      if (reply?.role === "assistant" && reply.status === "completed") history.push({ role: "user", content: message.text });
    } else if (message.status === "completed") {
      history.push({ role: "assistant", content: (message.historyText || message.text).slice(0, 8000) });
    }
  });
  return history.slice(-MAX_HISTORY);
}

function settleMessages(messages: Message[]): Message[] {
  return messages.map((message) =>
    message.role === "assistant" && message.status === "pending"
      ? { ...message, status: "cancelled" as const, errorKind: "cancelled" as const }
      : message,
  );
}

function readSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedSession;
    return Array.isArray(saved.messages) && typeof saved.conversationId === "string" ? saved : null;
  } catch {
    return null;
  }
}

function writeSession(session: SavedSession) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {}
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function ChatWorkspace({ hero }: { hero: ReactNode }) {
  const { preferences, loaded: preferencesLoaded, update: updatePreferences, reset: resetPreferences } = usePreferences();
  useTheme(preferences.theme, preferencesLoaded);
  const language = contentLanguage(preferences.language);
  const t = STRINGS[language];
  const api = useApiStatus();
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [restored, setRestored] = useState(false);
  const [caret, setCaret] = useState(0);
  const [composerFocused, setComposerFocused] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissedAt, setSlashDismissedAt] = useState<number | null>(null);
  const [actionId, setActionId] = useState<TrainingActionId | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [stats, setStats] = useState<SessionStats>(emptyStats);
  const [resetStage, setResetStage] = useState<"idle" | "confirm" | "done">("idle");
  const [recentChats, setRecentChats] = useState<ChatSummary[]>([]);
  const [currentChatId, setCurrentChatId] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const conversationId = useRef("");
  const generation = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const action = TRAINING_ACTIONS.find((item) => item.id === actionId) ?? null;
  const actionCopy = actionId ? t.actions.items[actionId] : null;
  const levelOptions = LEARNER_LEVELS.map((item) => ({ ...item, ...t.levels.items[item.id] }));
  const level = levelOptions.find((item) => item.id === preferences.levelId) ?? levelOptions[0];
  const levelLabel = (id: LearnerLevelId) => t.levels.items[id]?.label ?? id;
  const localPrompt = (prompt: Prompt): Prompt => ({ ...prompt, ...t.prompts.items[prompt.id] });

  const adoptConversation = (id: string) => {
    conversationId.current = id;
    setCurrentChatId(id);
  };

  useEffect(() => {
    const saved = readSession();
    if (saved) {
      const settled = settleMessages(saved.messages);
      adoptConversation(saved.conversationId);
      nextId.current = settled.reduce((max, message) => Math.max(max, message.id + 1), 0);
      setMessages(settled);
      setActionId(saved.actionId);
      setStats(saved.stats);
      setDraft(saved.draft);
    } else {
      adoptConversation(newConversationId());
    }
    setRecentChats(loadHistory<SavedSession>());
    setRestored(true);
    router.prefetch("/settings");
    return () => {
      abortRef.current?.abort();
      if (resetTimer.current) clearTimeout(resetTimer.current);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, [router]);

  useEffect(() => {
    if (!restored) return;
    writeSession({ conversationId: conversationId.current, messages, actionId, stats, draft });
  }, [restored, messages, actionId, stats, draft]);

  useEffect(() => {
    if (!restored || !messages.length) return;
    const firstQuestion = messages.find((message): message is UserMessage => message.role === "user" && !message.fromQuiz);
    if (!firstQuestion) return;
    const stored = upsertChat<SavedSession>({
      id: conversationId.current,
      title: chatTitle(firstQuestion.text),
      updatedAt: Date.now(),
      session: { conversationId: conversationId.current, messages: settleMessages(messages), actionId, stats, draft: "" },
    });
    setRecentChats(stored);
  }, [restored, messages, actionId, stats]);

  const lastMessage = messages[messages.length - 1];
  const scrollKey = `${messages.length}:${lastMessage?.role === "assistant" ? lastMessage.status : ""}`;

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    if (!messages.length) setScrolled(false);
  }, [scrollKey, messages.length]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`;
  }, [draft]);

  const anyDialogOpen = libraryOpen || profileOpen;

  const slash = (() => {
    const beforeCaret = draft.slice(0, caret);
    const match = beforeCaret.match(/(^|\s)\/([a-z-]*)$/i);
    if (!match) return null;
    return { start: caret - match[2].length - 1, end: caret, query: match[2].toLowerCase() };
  })();

  const slashItems: SlashItem[] = slash
    ? [
        ...TRAINING_ACTIONS.filter(
          (item) =>
            item.command.startsWith(slash.query) ||
            item.label.toLowerCase().replace(/\s+/g, "").includes(slash.query),
        ).map((item) => ({
          key: item.id,
          label: t.actions.items[item.id].label,
          description: t.actions.items[item.id].description,
          command: item.command,
          icon: ACTION_ICONS[item.id],
          active: item.id === actionId,
        })),
        ...(actionCopy && ["clear", "none", "off", "remove"].some((word) => word.startsWith(slash.query))
          ? [
              {
                key: "clear",
                label: t.actions.remove,
                description: t.actions.stopUsing(actionCopy.label),
                command: "clear",
                icon: CloseIcon,
                active: false,
              },
            ]
          : []),
      ]
    : [];

  const slashOpen = composerFocused && slash !== null && slash.start !== slashDismissedAt;
  const slashKey = slash ? `${slash.start}:${slash.query}` : "";

  useEffect(() => {
    setSlashIndex(0);
  }, [slashKey]);

  useEffect(() => {
    if (!slashKey) setSlashDismissedAt(null);
  }, [slashKey]);

  useEffect(() => {
    const handleKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (event.key === "/" && !typing && !anyDialogOpen) {
        event.preventDefault();
        textareaRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [anyDialogOpen]);

  const trimmed = draft.trim();
  const awaitingReply = messages.some((message) => message.role === "assistant" && message.status === "pending");
  const canSend = trimmed.length > 0 && !awaitingReply;
  const showCounter = draft.length >= COUNTER_THRESHOLD;
  const lastAssistantId = [...messages].reverse().find((message) => message.role === "assistant")?.id;
  const lastUser = [...messages].reverse().find((message): message is UserMessage => message.role === "user");

  const updateAssistant = (id: number, patch: Partial<AssistantMessage>) => {
    setMessages((current) =>
      current.map((message) => (message.id === id && message.role === "assistant" ? { ...message, ...patch } : message)),
    );
  };

  const runRequest = async (replyId: number, body: ChatRequest, quizMessageId?: number) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const runGeneration = generation.current;

    try {
      const response = await sendChat(body, controller.signal);
      if (generation.current !== runGeneration) return;
      updateAssistant(replyId, {
        status: response.status,
        text: response.answer,
        historyText: response.history_text ?? response.answer,
        quiz: response.quiz,
        quizSelected: null,
        quizCorrect: null,
        mock: response.mock,
        cached: Boolean(response.cached),
        cachedAt: response.cached_at ?? null,
        cachedPrompt: response.cached_prompt ?? null,
        errorKind: undefined,
        errorDetail: undefined,
        errorCode: undefined,
      });
      if (quizMessageId !== undefined && body.answer_correct === undefined && typeof response.answer_correct === "boolean") {
        const correct = response.answer_correct;
        updateAssistant(quizMessageId, { quizCorrect: correct });
        if (correct) setStats((current) => ({ ...current, quizCorrect: current.quizCorrect + 1 }));
      }
    } catch (error) {
      if (generation.current !== runGeneration) return;
      const apiError = error instanceof ApiError ? error : new ApiError("server", "");
      updateAssistant(replyId, {
        status: apiError.kind === "cancelled" ? "cancelled" : "error",
        text: "",
        errorKind: apiError.kind,
        errorDetail: apiError.kind === "server" || apiError.kind === "validation" ? apiError.message : undefined,
        errorCode: apiError.code,
      });
      if (apiError.kind === "network") api.check();
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const dispatch = (text: string, options: DispatchOptions) => {
    const body: ChatRequest = {
      conversation_id: conversationId.current || newConversationId(),
      message: text.slice(0, 4000),
      language,
      ui_language: language,
      learner_level: preferences.levelId,
      action: options.action,
      model: "dslm",
      history: buildHistory(messages),
      ...(options.learnerAnswer !== undefined && { learner_answer: options.learnerAnswer.slice(0, 1000) }),
      ...(options.quizQuestion !== undefined && { quiz_question: options.quizQuestion.slice(0, 1000) }),
      ...(options.answerCorrect !== undefined && { answer_correct: options.answerCorrect }),
    };
    const replyId = nextId.current + 1;
    const userMessage: UserMessage = { id: nextId.current, role: "user", text, fromQuiz: options.fromQuiz };
    const reply: AssistantMessage = {
      id: replyId,
      role: "assistant",
      status: "pending",
      text: "",
      actionId: options.action === "check_answer" ? null : options.action,
      levelId: preferences.levelId,
      language,
      request: body,
      quizMessageId: options.quizMessageId,
    };
    nextId.current += 2;
    setMessages((current) => [...current, userMessage, reply]);
    runRequest(replyId, body, options.quizMessageId);
  };

  const send = () => {
    if (!canSend) return;
    const chosen = actionId ?? "explain_concept";
    dispatch(trimmed, {
      action: chosen,
      ...(chosen === "explain_wrong_answer" && { learnerAnswer: trimmed }),
    });
    countQuestion(actionId);
    setDraft("");
    requestAnimationFrame(() => threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
  };

  const countQuestion = (id: TrainingActionId | null) => {
    setStats((current) => ({
      ...current,
      questions: current.questions + 1,
      actions: id ? { ...current.actions, [id]: (current.actions[id] ?? 0) + 1 } : current.actions,
    }));
  };

  const followUp = (message: AssistantMessage, id: TrainingActionId) => {
    if (awaitingReply) return;
    setActionId(id);
    if (id === "explain_wrong_answer") {
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    const index = messages.findIndex((item) => item.id === message.id);
    const topic = messages
      .slice(0, index)
      .reverse()
      .find((item): item is UserMessage => item.role === "user" && !item.fromQuiz);
    if (!topic) return;
    dispatch(topic.text, { action: id });
    countQuestion(id);
    requestAnimationFrame(() => threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
  };

  const answerQuiz = (message: AssistantMessage, index: number) => {
    if (!message.quiz || awaitingReply) return;
    const quiz = message.quiz;
    const answerText = `${String.fromCharCode(65 + index)}) ${quiz.options[index]}`;
    const known = quiz.correct_index !== null ? index === quiz.correct_index : null;
    updateAssistant(message.id, { quizSelected: index, quizCorrect: known });
    setStats((current) => ({
      ...current,
      quizAnswered: current.quizAnswered + 1,
      quizCorrect: current.quizCorrect + (known ? 1 : 0),
    }));
    dispatch(answerText, {
      action: "check_answer",
      learnerAnswer: answerText,
      quizQuestion: quiz.question,
      ...(known !== null && { answerCorrect: known }),
      quizMessageId: message.id,
      fromQuiz: true,
    });
  };

  const retry = (message: AssistantMessage) => {
    if (awaitingReply) return;
    updateAssistant(message.id, { status: "pending", text: "", feedback: undefined, errorKind: undefined, errorDetail: undefined, errorCode: undefined });
    runRequest(message.id, message.request, message.quizMessageId);
  };

  const copyAnswer = async (message: AssistantMessage) => {
    if (!(await copyText(message.text))) return;
    if (copyTimer.current) clearTimeout(copyTimer.current);
    setCopiedId(message.id);
    setAnnouncement(t.chat.copied);
    copyTimer.current = setTimeout(() => setCopiedId(null), 1600);
  };

  const giveFeedback = (message: AssistantMessage, value: Feedback) => {
    const next = message.feedback === value ? undefined : value;
    updateAssistant(message.id, { feedback: next });
    if (next) setAnnouncement(t.chat.feedbackThanks);
  };

  const editLastMessage = () => {
    if (!lastUser || lastUser.fromQuiz || awaitingReply) return;
    setMessages((current) => current.filter((message) => message.id !== lastUser.id && message.id !== lastUser.id + 1));
    setDraft(lastUser.text);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(lastUser.text.length, lastUser.text.length);
    });
  };

  const stop = () => abortRef.current?.abort();

  const applyPrompt = (prompt: Prompt) => {
    setDraft(prompt.text);
    setLibraryOpen(false);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(prompt.text.length, prompt.text.length);
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send();
  };

  const applySlashItem = (item: SlashItem) => {
    if (!slash) return;
    const before = draft.slice(0, slash.start);
    let after = draft.slice(slash.end);
    if (!before.trim() || /\s$/.test(before)) after = after.replace(/^\s+/, "");
    setActionId(item.key === "clear" ? null : (item.key as TrainingActionId));
    setDraft(before + after);
    setSlashDismissedAt(null);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(before.length, before.length);
      setCaret(before.length);
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen && slash && !event.nativeEvent.isComposing) {
      if ((event.key === "ArrowDown" || event.key === "ArrowUp") && slashItems.length) {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setSlashIndex((current) => (current + step + slashItems.length) % slashItems.length);
        return;
      }
      if (((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") && slashItems.length) {
        event.preventDefault();
        applySlashItem(slashItems[Math.min(slashIndex, slashItems.length - 1)]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSlashDismissedAt(slash.start);
        return;
      }
    }
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      const modifier = event.ctrlKey || event.metaKey;
      const shouldSend = preferences.enterToSend ? !event.shiftKey : modifier;
      if (shouldSend) {
        event.preventDefault();
        send();
      }
    }
    if (event.key === "Escape" && draft) {
      event.preventDefault();
      setDraft("");
    }
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    generation.current += 1;
    adoptConversation(newConversationId());
    setMessages([]);
    setDraft("");
    textareaRef.current?.focus();
  };

  const openChat = (id: string) => {
    const stored = loadHistory<SavedSession>().find((chat) => chat.id === id);
    if (!stored) return;
    abortRef.current?.abort();
    generation.current += 1;
    const settled = settleMessages(stored.session.messages);
    adoptConversation(stored.id);
    nextId.current = settled.reduce((max, message) => Math.max(max, message.id + 1), 0);
    setMessages(settled);
    setActionId(stored.session.actionId);
    setStats(stored.session.stats ?? emptyStats());
    setDraft("");
    setMobileNavOpen(false);
  };

  const removeChat = (id: string) => {
    setRecentChats(deleteChat<SavedSession>(id));
    if (id === conversationId.current) startNewChat();
  };

  const goHome = () => {
    setActionId(null);
    startNewChat();
  };

  const endSession = () => {
    setActionId(null);
    setStats(emptyStats());
    startNewChat();
  };

  const resetDemo = () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    const hasProgress = messages.length > 0 || draft.length > 0;
    if (hasProgress && resetStage !== "confirm") {
      setResetStage("confirm");
      resetTimer.current = setTimeout(() => setResetStage("idle"), 3000);
      return;
    }
    endSession();
    resetPreferences();
    setLibraryOpen(false);
    setResetStage("done");
    resetTimer.current = setTimeout(() => setResetStage("idle"), 1600);
  };

  const selectAction = (id: TrainingActionId) => {
    setActionId((current) => (current === id ? null : id));
    textareaRef.current?.focus();
  };

  const sendHint = preferences.enterToSend ? t.composer.hintEnter : t.composer.hintModifier;

  return (
    <I18nProvider language={language}>
      <div className="flex h-dvh overflow-hidden bg-canvas md:bg-rail">
        <Sidebar
          onHome={goHome}
          onNewChat={startNewChat}
          activeAction={actionId}
          onSelectAction={selectAction}
          mobileOpen={mobileNavOpen}
          onMobileOpenChange={setMobileNavOpen}
          onOpenSettings={() => router.push("/settings")}
          onOpenProfile={() => setProfileOpen(true)}
          onEndSession={endSession}
          displayName={preferences.displayName}
          accountSubtitle={`${level.label} · ${t.languages[preferences.language]}`}
          recentChats={recentChats}
          currentChatId={messages.length ? currentChatId : ""}
          onOpenChat={openChat}
          onDeleteChat={removeChat}
        />

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas md:my-2 md:mr-2 md:rounded-xl md:border md:border-line">
          <div className="absolute right-3 top-3 z-10 hidden md:block">
            <ApiStatusBadge
              status={api.status}
              checking={api.checking}
              latencyMs={api.latencyMs}
              checkedAt={api.checkedAt}
              onCheck={api.check}
              modelMode={api.modelMode}
            />
          </div>
          <span role="status" className="sr-only">
            {api.status === "checking" ? "" : t.status.long[api.status]}
          </span>
          <span role="status" className="sr-only">
            {announcement}
          </span>

          <header
            className={`relative z-10 shrink-0 border-b bg-canvas/90 pt-[env(safe-area-inset-top)] backdrop-blur transition-colors duration-200 md:hidden ${
              scrolled ? "border-line" : "border-transparent"
            }`}
          >
            <div className="relative flex h-14 items-center justify-between px-1.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label={t.sidebar.openMenu}
                aria-controls="app-sidebar"
                aria-expanded={mobileNavOpen}
                className="focus-ring flex h-10 w-10 items-center justify-center rounded-xl text-ink transition-colors hover:bg-chip-hover active:bg-chip-active"
              >
                <MenuIcon width={20} height={20} />
              </button>
              <div className="pointer-events-none absolute inset-x-24 flex flex-col items-center justify-center text-center">
                <span className="flex max-w-full items-center gap-1.5">
                  <BrandLogo className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate text-ui font-semibold tracking-[-0.015em] text-ink-strong">{APP_NAME}</span>
                </span>
                {actionCopy && (
                  <span className="max-w-full animate-fade-up truncate text-2xs text-ink-muted">{actionCopy.label}</span>
                )}
              </div>
              <ApiStatusBadge
                compact
                status={api.status}
                checking={api.checking}
                latencyMs={api.latencyMs}
                checkedAt={api.checkedAt}
                onCheck={api.check}
                modelMode={api.modelMode}
              />
            </div>
          </header>

          <div
            className="flex-1 overflow-y-auto overscroll-contain"
            onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 4)}
          >
            {messages.length === 0 ? (
              <section aria-label={t.hero.title} className="flex min-h-full flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
                {hero}

                <div className="mt-7 w-full max-w-sm animate-fade-up sm:hidden">
                  <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                    {FEATURED_PROMPTS.flat()
                      .slice(0, 4)
                      .map((prompt) => (
                        <li key={prompt.id}>
                          <button
                            type="button"
                            onClick={() => applyPrompt(localPrompt(prompt))}
                            className="focus-ring flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-ui text-ink-body transition-colors hover:bg-chip-hover active:bg-chip-active"
                          >
                            <span className="flex-1">{localPrompt(prompt).label}</span>
                            <ArrowUpIcon width={14} height={14} className="shrink-0 rotate-45 text-ink-muted" />
                          </button>
                        </li>
                      ))}
                  </ul>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setLibraryOpen(true)}
                    className="focus-ring mx-auto mt-3 flex h-9 items-center gap-1.5 rounded-full px-3 text-ui font-medium text-ink-muted transition-colors hover:text-ink active:bg-chip-active"
                  >
                    <BookIcon width={14} height={14} />
                    {t.prompts.more}
                  </button>
                </div>

                <div className="mt-9 hidden w-full max-w-composer animate-fade-up flex-col items-center gap-2 sm:flex">
                  {FEATURED_PROMPTS.map((row, rowIndex) => (
                    <ul key={rowIndex} className="flex flex-wrap justify-center gap-2">
                      {row.map((prompt) => (
                        <li key={prompt.id}>
                          <button
                            type="button"
                            onClick={() => applyPrompt(localPrompt(prompt))}
                            className={`${CHIP_CLASS} border border-line bg-chip hover:border-line-strong hover:bg-chip-hover active:bg-chip-active`}
                          >
                            {localPrompt(prompt).label}
                          </button>
                        </li>
                      ))}
                      {rowIndex === FEATURED_PROMPTS.length - 1 && (
                        <li>
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => setLibraryOpen(true)}
                            className={`${CHIP_CLASS} text-ink-muted hover:bg-chip-hover hover:text-ink active:bg-chip-active`}
                          >
                            <BookIcon width={14} height={14} />
                            {t.prompts.more}
                          </button>
                        </li>
                      )}
                    </ul>
                  ))}
                </div>
              </section>
            ) : (
              <section
                aria-label={APP_NAME}
                className="mx-auto w-full max-w-composer px-4 py-6 sm:px-6 sm:py-10 md:pt-16 min-[1920px]:max-w-[880px]"
              >
                <ol className="flex flex-col gap-6">
                  {messages.map((message) => {
                    if (message.role === "user") {
                      const editable = message.id === lastUser?.id && !message.fromQuiz && !awaitingReply;
                      return (
                        <li key={message.id} className="group/msg flex animate-fade-up items-start justify-end gap-1.5">
                          {editable && (
                            <button
                              type="button"
                              onClick={editLastMessage}
                              aria-label={t.chat.edit}
                              title={t.chat.edit}
                              className={`${ICON_BUTTON} mt-1.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/msg:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100`}
                            >
                              <PencilIcon width={14} height={14} />
                            </button>
                          )}
                          <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl bg-composer px-4 py-2.5 text-body text-ink sm:max-w-[80%]">
                            <span className="sr-only">{t.chat.you}: </span>
                            {message.text}
                          </p>
                        </li>
                      );
                    }

                    const isLast = message.id === lastAssistantId;
                    const errorText =
                      message.errorCode === "model_auth_failed"
                        ? t.chat.modelAuth
                        : message.errorCode && ["model_error", "model_unreachable", "model_unavailable"].includes(message.errorCode)
                          ? t.chat.modelOffline
                          : message.errorDetail || (message.errorKind ? t.chat.errors[message.errorKind] : t.chat.errors.server);
                    const actionLabel = message.actionId ? t.actions.items[message.actionId].label : null;

                    return (
                      <li key={message.id} className="group/msg flex animate-fade-up justify-start gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas">
                          <BrandLogo className={`h-4 w-4 ${message.status === "pending" ? "animate-mark-think" : ""}`} />
                        </span>
                        <div className="min-w-0 max-w-[88%] flex-1 pt-0.5 sm:max-w-[80%]">
                          <span className="sr-only">{APP_NAME}: </span>
                          {message.status === "pending" ? (
                            <ThinkingIndicator actionId={message.actionId} />
                          ) : message.status === "error" || message.status === "cancelled" ? (
                            <div role={message.status === "error" ? "alert" : undefined}>
                              <p className={`text-body ${message.status === "error" ? "text-alert" : "text-ink-muted"}`}>
                                {message.status === "cancelled" ? t.chat.stopped : errorText}
                              </p>
                              <button
                                type="button"
                                onClick={() => retry(message)}
                                disabled={awaitingReply}
                                className="focus-ring mt-2 inline-flex h-7 items-center gap-1.5 rounded-lg border border-line px-2.5 text-caption font-medium text-ink-body transition-colors hover:bg-chip-hover disabled:opacity-50"
                              >
                                <RetryIcon width={13} height={13} />
                                {t.chat.retry}
                              </button>
                            </div>
                          ) : (
                            <>
                              <RichText text={message.text} lang={message.language} />
                              {message.quiz && (
                                <QuizCard
                                  quiz={message.quiz}
                                  selected={message.quizSelected ?? null}
                                  correct={message.quizCorrect ?? null}
                                  disabled={awaitingReply}
                                  onSelect={(index) => answerQuiz(message, index)}
                                />
                              )}
                              <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
                                <div
                                  className={`-ml-1.5 flex items-center transition-opacity duration-150 ${
                                    isLast
                                      ? ""
                                      : "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/msg:opacity-100 [@media(hover:hover)]:group-focus-within/msg:opacity-100"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => copyAnswer(message)}
                                    aria-label={copiedId === message.id ? t.chat.copied : t.chat.copy}
                                    title={copiedId === message.id ? t.chat.copied : t.chat.copy}
                                    className={ICON_BUTTON}
                                  >
                                    {copiedId === message.id ? (
                                      <CheckIcon width={14} height={14} className="text-success" />
                                    ) : (
                                      <CopyIcon width={14} height={14} />
                                    )}
                                  </button>
                                  {isLast && (
                                    <button
                                      type="button"
                                      onClick={() => retry(message)}
                                      disabled={awaitingReply}
                                      aria-label={t.chat.regenerate}
                                      title={t.chat.regenerate}
                                      className={ICON_BUTTON}
                                    >
                                      <RetryIcon width={14} height={14} />
                                    </button>
                                  )}
                                  {(["up", "down"] as const).map((value) => {
                                    const pressed = message.feedback === value;
                                    const FeedbackIcon = value === "up" ? ThumbUpIcon : ThumbDownIcon;
                                    const label = value === "up" ? t.chat.helpful : t.chat.notHelpful;
                                    return (
                                      <button
                                        key={value}
                                        type="button"
                                        onClick={() => giveFeedback(message, value)}
                                        aria-pressed={pressed}
                                        aria-label={label}
                                        title={label}
                                        className={`${ICON_BUTTON} ${pressed ? "bg-chip-active text-ink" : ""}`}
                                      >
                                        <FeedbackIcon width={14} height={14} />
                                      </button>
                                    );
                                  })}
                                </div>
                                <p className="flex flex-wrap items-center gap-x-1.5 font-mono text-2xs text-ink-muted">
                                  {actionLabel && (
                                    <>
                                      <span>{actionLabel}</span>
                                      <span aria-hidden="true">·</span>
                                    </>
                                  )}
                                  <span>{levelLabel(message.levelId)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{t.languages[message.language]}</span>
                                  {message.status === "refused" && (
                                    <span className="ml-1 rounded bg-chip-active px-1.5 py-px font-sans font-medium text-ink-body">
                                      {t.chat.outsideScope}
                                    </span>
                                  )}
                                  {message.cached && (
                                    <span
                                      title={t.chat.cachedHint(
                                        message.cachedAt ? new Date(message.cachedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short", hour12: false }) : "",
                                        message.cachedPrompt ?? "",
                                      )}
                                      className="ml-1 inline-flex h-4 w-4 cursor-help items-center justify-center"
                                    >
                                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-focus" />
                                      <span className="sr-only">
                                        {t.chat.cached}. {t.chat.cachedHint("")}
                                      </span>
                                    </span>
                                  )}
                                  {message.mock && (
                                    <span className="ml-1 rounded bg-chip-active px-1.5 py-px font-sans font-medium text-ink-body">
                                      {t.chat.mock}
                                    </span>
                                  )}
                                </p>
                              </div>
                              {isLast && message.status === "completed" && !awaitingReply && (
                                <div className="mt-3 flex flex-wrap items-center gap-1.5 animate-fade-up">
                                  <span className="mr-0.5 text-caption text-ink-muted">{t.chat.followUp}</span>
                                  {FOLLOW_UPS.filter((id) => id !== message.actionId).map((id) => {
                                    const FollowIcon = ACTION_ICONS[id];
                                    return (
                                      <button
                                        key={id}
                                        type="button"
                                        onClick={() => followUp(message, id)}
                                        className="focus-ring inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-chip px-2.5 text-caption font-medium text-ink-body transition-colors duration-150 hover:border-line-strong hover:bg-chip-hover active:bg-chip-active"
                                      >
                                        <FollowIcon width={13} height={13} className="text-ink-muted" />
                                        {t.actions.items[id].label}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div ref={threadEndRef} />
              </section>
            )}
          </div>

          <div className="px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-4 sm:pb-4">
            <form
              onSubmit={handleSubmit}
              className="relative mx-auto flex w-full max-w-composer flex-col rounded-2xl border border-composer-line bg-composer transition-[border-color,box-shadow] duration-150 focus-within:border-composer-focus focus-within:shadow-[0_0_0_4px_rgb(var(--ink)/0.05)] min-[1920px]:max-w-[880px]"
            >
              <label htmlFor="prompt-input" className="sr-only">
                {t.composer.srLabel}
              </label>
              {slashOpen && slash && (
                <SlashMenu
                  id={SLASH_MENU_ID}
                  items={slashItems}
                  activeIndex={Math.min(slashIndex, Math.max(slashItems.length - 1, 0))}
                  query={slash.query}
                  onHover={setSlashIndex}
                  onSelect={applySlashItem}
                />
              )}
              <span role="status" className="sr-only">
                {slashOpen ? (slashItems.length ? t.actions.menuStatus(slashItems.length) : t.actions.menuEmpty) : ""}
              </span>
              {action && actionCopy && (
                <div className="flex px-3 pt-3">
                  <span className="inline-flex h-7 max-w-full animate-fade-up items-center gap-1 rounded-lg bg-canvas pl-2.5 pr-0.5 text-caption font-medium text-ink shadow-chip ring-1 ring-composer-line">
                    <span className="truncate">{actionCopy.label}</span>
                    <button
                      type="button"
                      onClick={() => setActionId(null)}
                      aria-label={t.composer.removeTag(actionCopy.label)}
                      className="focus-ring flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-chip-hover hover:text-ink"
                    >
                      <CloseIcon width={12} height={12} />
                    </button>
                  </span>
                </div>
              )}
              <textarea
                id="prompt-input"
                ref={textareaRef}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setCaret(event.target.selectionStart);
                }}
                onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
                onFocus={() => setComposerFocused(true)}
                onBlur={() => setComposerFocused(false)}
                onKeyDown={handleKeyDown}
                maxLength={MAX_PROMPT_LENGTH}
                rows={1}
                placeholder={actionCopy?.placeholder ?? t.composer.placeholder}
                aria-describedby="composer-hint"
                aria-controls={slashOpen ? SLASH_MENU_ID : undefined}
                aria-activedescendant={
                  slashOpen && slashItems.length
                    ? slashOptionId(SLASH_MENU_ID, slashItems[Math.min(slashIndex, slashItems.length - 1)].key)
                    : undefined
                }
                className={`min-h-[60px] w-full resize-none bg-transparent px-4 text-base leading-6 text-ink outline-none placeholder:text-ink-muted sm:min-h-[84px] sm:text-body [@media(max-height:500px)]:min-h-[44px] ${
                  action ? "pt-2.5" : "pt-3.5 sm:pt-4"
                }`}
              />
              <div className="flex items-center justify-between gap-2 px-2 pb-2">
                <div className="flex min-w-0 items-center gap-1">
                  <OptionSelect
                    label={t.levels.label}
                    options={levelOptions}
                    value={level}
                    onChange={(option) => updatePreferences({ levelId: option.id as LearnerLevelId })}
                  />
                  <LanguageToggle value={preferences.language} onChange={(language) => updatePreferences({ language })} />
                </div>
                <div className="flex items-center gap-3">
                  {showCounter && (
                    <span className="font-mono text-2xs tabular-nums text-ink-muted">
                      {draft.length}/{MAX_PROMPT_LENGTH}
                    </span>
                  )}
                  {awaitingReply ? (
                    <button
                      type="button"
                      onClick={stop}
                      aria-label={t.composer.stop}
                      className="focus-ring flex h-8 w-8 items-center justify-center rounded-full bg-send-active text-canvas transition-colors hover:bg-ink-body"
                    >
                      <StopIcon width={16} height={16} />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!canSend}
                      aria-label={t.composer.send}
                      className={`focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 ${
                        canSend ? "bg-send-active text-canvas hover:bg-ink-body" : "cursor-not-allowed bg-chip-active text-send-idle"
                      }`}
                    >
                      <ArrowUpIcon width={16} height={16} strokeWidth={2} />
                    </button>
                  )}
                </div>
              </div>
            </form>
            <div className="mx-auto mt-2 max-w-composer text-center text-2xs text-ink-muted min-[1920px]:max-w-[880px]">
              <span id="composer-hint">
                <span className="hidden sm:[@media(hover:hover)]:inline">{sendHint}</span>
                {t.composer.footer}
              </span>
              <span aria-hidden="true"> · </span>
              <button
                type="button"
                onClick={resetDemo}
                className={`focus-ring rounded px-0.5 font-medium underline decoration-line-strong underline-offset-2 transition-colors duration-150 hover:text-ink hover:decoration-ink ${
                  resetStage === "confirm" ? "text-alert decoration-alert hover:text-alert hover:decoration-alert" : ""
                }`}
              >
                {resetStage === "confirm" ? t.composer.resetConfirm : resetStage === "done" ? t.composer.resetDone : t.composer.reset}
              </button>
              <span role="status" className="sr-only">
                {resetStage === "confirm" ? t.composer.resetConfirmSr : resetStage === "done" ? t.composer.resetDoneSr : ""}
              </span>
            </div>
          </div>
        </main>

        <PromptLibraryDialog open={libraryOpen} onClose={() => setLibraryOpen(false)} onSelect={applyPrompt} />
        <ProfileDialog
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          displayName={preferences.displayName}
          onRename={(displayName) => updatePreferences({ displayName })}
          levelLabel={level.label}
          languageName={t.languages[preferences.language]}
          stats={stats}
          onEndSession={endSession}
        />
      </div>
    </I18nProvider>
  );
}
