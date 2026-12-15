"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { ChatSummary } from "@/lib/history";
import { APP_NAME } from "@/lib/i18n";
import { TRAINING_ACTIONS, type TrainingActionId } from "@/lib/prompts";
import { BrandLogo } from "./BrandLogo";
import { ACTION_ICONS } from "./actionIcons";
import { useT } from "./I18n";
import { HomeIcon, PlusIcon, SettingsIcon, SidebarIcon, TrashIcon } from "./icons";

const STORAGE_KEY = "dslm.sidebar";
const MOBILE_QUERY = "(max-width: 767px)";
const AUTO_OPEN_QUERY = "(min-width: 1024px)";

type SidebarState = "auto" | "open" | "closed";

function isMobile(): boolean {
  return window.matchMedia(MOBILE_QUERY).matches;
}

type RailButtonProps = {
  label: string;
  active?: boolean;
  emphasis?: boolean;
  onClick?: () => void;
  children: ReactNode;
  ariaProps?: Record<string, string | boolean | undefined>;
};

function RailButton({ label, active = false, emphasis = false, onClick, children, ariaProps }: RailButtonProps) {
  const tone = active
    ? "bg-rail-active text-ink-strong"
    : emphasis
      ? "text-ink-strong hover:bg-rail-hover sidebar-open:bg-canvas sidebar-open:shadow-chip sidebar-open:ring-1 sidebar-open:ring-line sidebar-open:hover:bg-chip-hover"
      : "text-ink-body hover:bg-rail-hover hover:text-ink-strong";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`focus-ring group relative flex h-8 w-full items-center gap-3 rounded-lg px-2 text-ui font-medium transition-colors duration-150 ${tone}`}
      {...ariaProps}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">{children}</span>
      <span className="truncate whitespace-nowrap transition-opacity duration-150 sidebar-closed:pointer-events-none sidebar-closed:opacity-0">
        {label}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full top-1/2 z-40 ml-3 hidden -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-2xs font-medium text-canvas opacity-0 shadow-menu transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100 sidebar-closed:flex"
      >
        {label}
      </span>
    </button>
  );
}

function SectionLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <>
      <h2 id={id} className="mb-1.5 px-2 eyebrow sidebar-closed:sr-only">
        {children}
      </h2>
      <div className="mx-2 mb-2 hidden h-px bg-line sidebar-closed:block" role="presentation" />
    </>
  );
}

type SidebarProps = {
  onHome: () => void;
  onNewChat: () => void;
  activeAction: TrainingActionId | null;
  onSelectAction: (action: TrainingActionId) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onEndSession: () => void;
  displayName: string;
  accountSubtitle: string;
  recentChats: ChatSummary[];
  currentChatId: string;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
};

export function Sidebar({
  onHome,
  onNewChat,
  activeAction,
  onSelectAction,
  mobileOpen,
  onMobileOpenChange,
  onOpenSettings,
  onOpenProfile,
  onEndSession,
  displayName,
  accountSubtitle,
  recentChats,
  currentChatId,
  onOpenChat,
  onDeleteChat,
}: SidebarProps) {
  const t = useT();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [state, setState] = useState<SidebarState>("auto");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [shortcutKey, setShortcutKey] = useState("Ctrl");
  const menuRef = useRef<HTMLDivElement>(null);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  const toggle = useCallback(() => {
    if (isMobile()) {
      onMobileOpenChange(false);
      return;
    }
    const open = state === "auto" ? window.matchMedia(AUTO_OPEN_QUERY).matches : state === "open";
    const next = open ? "closed" : "open";
    setState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {}
  }, [state, onMobileOpenChange]);

  const closeOnMobile = () => {
    if (isMobile()) onMobileOpenChange(false);
  };

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcutKey("⌘");
    if (isMobile()) return;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "open" || stored === "closed") setState(stored);
    } catch {}
  }, []);

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const handleChange = () => {
      if (!query.matches) onMobileOpenChange(false);
    };
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, [onMobileOpenChange]);

  useEffect(() => {
    if (mobileOpen) toggleButtonRef.current?.focus();
  }, [mobileOpen]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "b" && !isMobile()) {
        event.preventDefault();
        toggle();
      }
      if (event.key === "Escape" && mobileOpen && !menuOpen) onMobileOpenChange(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [toggle, mobileOpen, menuOpen, onMobileOpenChange]);

  useEffect(() => {
    if (!menuOpen) {
      setConfirmEnd(false);
      return;
    }
    const handlePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        avatarButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  return (
    <div className="sidebar contents" data-state={state}>
      <div className="relative w-0 shrink-0 md:w-12 md:transition-[width] md:duration-200 md:ease-out md:sidebar-open:w-64">
        {mobileOpen && (
          <button
            type="button"
            aria-label={t.sidebar.close}
            tabIndex={-1}
            onClick={() => onMobileOpenChange(false)}
            className="fixed inset-0 z-40 animate-fade-up bg-black/40 md:hidden"
          />
        )}
        <aside
          id="app-sidebar"
          aria-label={APP_NAME}
          className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,85vw)] flex-col bg-rail px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] shadow-menu transition-[transform,visibility] duration-200 ease-out md:absolute md:z-30 md:w-12 md:translate-x-0 md:pb-2 md:pt-2 md:shadow-none md:transition-[width] md:sidebar-open:w-64 [@media(max-height:560px)]:overflow-y-auto ${
            mobileOpen ? "translate-x-0" : "max-md:invisible max-md:-translate-x-full"
          }`}
        >
          <div className="flex h-10 items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 pl-1.5 sidebar-closed:hidden">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-canvas shadow-chip ring-1 ring-line">
                <BrandLogo className="h-4 w-4 text-ink-strong" />
              </span>
              <span className="truncate text-ui font-semibold tracking-[-0.015em] text-ink-strong">{APP_NAME}</span>
            </div>
            <button
              ref={toggleButtonRef}
              type="button"
              onClick={toggle}
              aria-label={t.sidebar.toggle}
              aria-controls="app-sidebar"
              aria-keyshortcuts="Control+B Meta+B"
              className="focus-ring group relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-body transition-colors duration-150 hover:bg-rail-hover hover:text-ink-strong"
            >
              <SidebarIcon />
              <span
                role="tooltip"
                className="pointer-events-none absolute left-full top-1/2 z-40 ml-3 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-2xs font-medium text-canvas opacity-0 shadow-menu transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                <span className="sidebar-closed:hidden">{t.sidebar.close}</span>
                <span className="hidden sidebar-closed:inline">{t.sidebar.open}</span>
                <span className="font-mono text-ink-subtle">{shortcutKey} B</span>
              </span>
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-0.5">
            <RailButton
              label={t.sidebar.newChat}
              emphasis
              onClick={() => {
                onNewChat();
                closeOnMobile();
              }}
            >
              <PlusIcon />
            </RailButton>
            <nav aria-label={t.sidebar.home} className="mt-1.5">
              <RailButton
                label={t.sidebar.home}
                active={activeAction === null}
                onClick={() => {
                  onHome();
                  closeOnMobile();
                }}
                ariaProps={{ "aria-current": activeAction === null ? "page" : undefined }}
              >
                <HomeIcon />
              </RailButton>
            </nav>
          </div>

          <div role="group" aria-labelledby="training-actions-heading" className="mt-6">
            <SectionLabel id="training-actions-heading">{t.actions.heading}</SectionLabel>
            <ul className="flex flex-col gap-0.5">
              {TRAINING_ACTIONS.map(({ id }) => {
                const ActionIcon = ACTION_ICONS[id];
                const selected = activeAction === id;
                return (
                  <li key={id}>
                    <RailButton
                      label={t.actions.items[id].label}
                      active={selected}
                      onClick={() => {
                        onSelectAction(id);
                        closeOnMobile();
                      }}
                      ariaProps={{ "aria-pressed": selected }}
                    >
                      <ActionIcon />
                    </RailButton>
                  </li>
                );
              })}
            </ul>
          </div>

          <div
            role="group"
            aria-labelledby="recent-heading"
            className="mt-6 flex min-h-0 flex-1 flex-col sidebar-closed:hidden"
          >
            <h2 id="recent-heading" className="mb-1.5 px-2 eyebrow">
              {t.sidebar.recent}
            </h2>
            {recentChats.length ? (
              <ul className="-mr-1 flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain pr-1">
                {recentChats.map((chat) => {
                  const current = chat.id === currentChatId;
                  const confirming = pendingDelete === chat.id;
                  return (
                    <li key={chat.id} className="group/chat relative">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChat(chat.id);
                          closeOnMobile();
                        }}
                        aria-current={current ? "true" : undefined}
                        title={chat.title}
                        className={`focus-ring flex h-8 w-full items-center rounded-lg pl-2 pr-8 text-left text-ui transition-colors duration-150 ${
                          current ? "bg-rail-active text-ink-strong" : "text-ink-body hover:bg-rail-hover hover:text-ink-strong"
                        }`}
                      >
                        <span className="truncate">{chat.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirming) {
                            setPendingDelete(chat.id);
                            return;
                          }
                          setPendingDelete(null);
                          onDeleteChat(chat.id);
                        }}
                        onBlur={() => setPendingDelete((value) => (value === chat.id ? null : value))}
                        aria-label={confirming ? `${t.settings.confirm}: ${t.sidebar.deleteChat(chat.title)}` : t.sidebar.deleteChat(chat.title)}
                        title={confirming ? t.settings.confirm : t.sidebar.deleteChat(chat.title)}
                        className={`focus-ring absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md transition-[opacity,color,background-color] duration-150 ${
                          confirming
                            ? "bg-alert text-canvas opacity-100"
                            : "text-ink-muted hover:bg-chip-active hover:text-ink [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/chat:opacity-100"
                        }`}
                      >
                        <TrashIcon width={13} height={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-2 text-caption text-ink-muted">{t.sidebar.noRecent}</p>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-0.5 border-t border-line pt-2">
            <RailButton
              label={t.sidebar.settings}
              onClick={() => {
                closeOnMobile();
                onOpenSettings();
              }}
            >
              <SettingsIcon />
            </RailButton>

            <div ref={menuRef} className="relative">
              <button
                ref={avatarButtonRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls="account-menu"
                aria-label={t.sidebar.account}
                onClick={() => setMenuOpen((value) => !value)}
                className="focus-ring flex h-10 w-full items-center gap-2.5 rounded-lg px-1 text-left transition-colors duration-150 hover:bg-rail-hover"
              >
                <Image
                  src="/avatar.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6 shrink-0 rounded-full ring-1 ring-line"
                />
                <span className="min-w-0 transition-opacity duration-150 sidebar-closed:opacity-0">
                  <span className="block truncate text-ui font-medium leading-4 text-ink">{displayName}</span>
                  <span className="block truncate text-2xs text-ink-muted">{accountSubtitle}</span>
                </span>
              </button>
              {menuOpen && (
                <div
                  id="account-menu"
                  role="menu"
                  aria-label={t.sidebar.account}
                  className="absolute z-40 w-52 animate-fade-up rounded-xl border border-line bg-canvas p-1 shadow-menu sidebar-open:bottom-full sidebar-open:left-0 sidebar-open:mb-2 sidebar-closed:bottom-0 sidebar-closed:left-full sidebar-closed:ml-3"
                >
                  {[
                    { label: t.sidebar.profile, run: onOpenProfile, danger: false },
                    { label: t.sidebar.preferences, run: onOpenSettings, danger: false },
                    { label: confirmEnd ? t.sidebar.confirmEnd : t.sidebar.endSession, run: onEndSession, danger: true },
                  ].map((item) => (
                    <button
                      key={item.danger ? "end-session" : item.label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        if (item.danger && !confirmEnd) {
                          setConfirmEnd(true);
                          return;
                        }
                        setMenuOpen(false);
                        closeOnMobile();
                        item.run();
                      }}
                      className={`focus-ring block w-full rounded-lg px-2.5 py-1.5 text-left text-ui hover:bg-chip-hover ${
                        item.danger ? "text-alert" : "text-ink-body"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
