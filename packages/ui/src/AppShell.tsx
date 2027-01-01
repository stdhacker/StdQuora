import React, { useEffect, useMemo, useRef, useState } from "react";
import { APP_CONFIG } from "@std-quora/shared";
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Command,
  Download,
  Edit3,
  KeyRound,
  Maximize2,
  Menu,
  MessageSquarePlus,
  Minus,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { CredentialVault, WorkspaceStore as StorageWorkspaceStore } from "@std-quora/storage";
import type { NavSection } from "./mock/mockData.ts";
import { BrandIcon } from "./components/BrandIcon.tsx";
import { CommandPaletteModal } from "./components/CommandPaletteModal.tsx";
import { CompatibilityModal } from "./components/CompatibilityModal.tsx";
import { ExportChatModal } from "./components/ExportChatModal.tsx";
import { ProfileLoginModal } from "./components/ProfileLoginModal.tsx";
import { ProjectWorkspaceModal } from "./components/ProjectWorkspaceModal.tsx";
import {
  GitHubIcon,
  InstagramIcon,
  LinkedInIcon,
  TelegramIcon,
} from "./components/SocialIcons.tsx";
import { getChatRemainingLabel, useWorkspaceStore } from "./state/useWorkspaceStore.ts";
import { ChatView } from "./views/ChatView.tsx";
import { ConnectionsView } from "./views/ConnectionsView.tsx";
import { SettingsView } from "./views/SettingsView.tsx";
import { UsageView } from "./views/UsageView.tsx";

export interface AppShellProps {
  platform: "web" | "desktop" | "mobile";
  platformNote?: string;
  vault?: CredentialVault;
  workspaceStore?: StorageWorkspaceStore;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof KeyRound }> = [
  { id: "connections", label: "API Keys", icon: KeyRound },
  { id: "usage", label: "Usage", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

export function AppShell({ platform, vault, workspaceStore }: AppShellProps): React.ReactElement {
  const store = useWorkspaceStore({ vault, workspaceStore });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [exportModal, setExportModal] = useState<{
    open: boolean;
    scope: "current" | "selected" | "all";
  }>({ open: false, scope: "current" });
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [pendingDeleteChatId, setPendingDeleteChatId] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const isQuickMiniWindow =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("quick") === "1";

  // Per-chat three-dot menu & inline rename state
  const [chatMenuId, setChatMenuId] = useState<string | null>(null);
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isResizingRef = useRef(false);
  const latestWidthRef = useRef(store.sidebarWidth);
  latestWidthRef.current = store.sidebarWidth;

  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = (): void => {
      const prefersDark =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      const effectiveDark =
        store.settings.theme === "system" ? prefersDark : store.settings.theme === "dark";
      if (effectiveDark) {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
      root.dataset.accent = store.settings.accentColor;
      root.style.fontSize =
        store.settings.fontSize === "sm"
          ? "14px"
          : store.settings.fontSize === "lg"
            ? "17px"
            : "16px";
    };
    applyTheme();
    if (store.settings.theme === "system" && typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const listener = (): void => applyTheme();
      mq.addEventListener("change", listener);
      return () => mq.removeEventListener("change", listener);
    }
  }, [store.settings.theme, store.settings.accentColor, store.settings.fontSize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        store.createNewChat();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSidebarCollapsed(false);
        setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 0);
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if (mod && e.shiftKey && e.key === "Delete") {
        e.preventDefault();
        setClearConfirmOpen(true);
      } else if (e.key === "Escape") {
        store.closeCompatPrompt();
        setMobileMenuOpen(false);
        setChatMenuId(null);
        setRenamingChatId(null);
        setExportModal((prev) => ({ ...prev, open: false }));
        setClearConfirmOpen(false);
        setPendingDeleteChatId(null);
        setCommandPaletteOpen(false);
        setProjectsModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [store]);

  useEffect(() => {
    const closeMenu = (): void => setChatMenuId(null);
    if (chatMenuId) {
      window.addEventListener("click", closeMenu);
      return () => window.removeEventListener("click", closeMenu);
    }
  }, [chatMenuId]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent): void => {
      if (!isResizingRef.current) return;
      store.setSidebarWidth(e.clientX, false);
    };
    const onMouseUp = (): void => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      store.setSidebarWidth(latestWidthRef.current, true);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [store]);

  const filteredSearchResults = useMemo(
    () => store.searchConversations(chatSearch),
    [chatSearch, store],
  );

  const requestDeleteChat = (conversationId: string): void => {
    if (store.settings.confirmBeforeDelete) {
      setPendingDeleteChatId(conversationId);
    } else {
      store.deleteConversation(conversationId);
    }
  };

  const renderSection = (): React.ReactElement => {
    switch (store.activeSection) {
      case "chat":
        return (
          <ChatView
            store={store}
            onOpenExport={() => setExportModal({ open: true, scope: "current" })}
            onRequestDeleteChat={requestDeleteChat}
          />
        );
      case "connections":
        return <ConnectionsView store={store} />;
      case "usage":
        return <UsageView store={store} />;
      case "settings":
        return (
          <SettingsView
            store={store}
            platform={platform}
            onOpenExportAll={() => setExportModal({ open: true, scope: "all" })}
            onRequestClearHistory={() => setClearConfirmOpen(true)}
          />
        );
      default:
        return (
          <ChatView
            store={store}
            onOpenExport={() => setExportModal({ open: true, scope: "current" })}
            onRequestDeleteChat={requestDeleteChat}
          />
        );
    }
  };

  const renderChatList = (closeMobile?: boolean): React.ReactNode => {
    if (filteredSearchResults.length === 0) {
      return (
        <p className="px-2 py-5 text-[11px] text-slate-400 dark:text-slate-500 text-center">
          {store.conversations.length === 0 ? "No conversations" : "No matches"}
        </p>
      );
    }

    return filteredSearchResults.map(({ conversation: conv, snippet }) => {
      const selected = store.activeSection === "chat" && store.activeConversation?.id === conv.id;
      const isRenaming = renamingChatId === conv.id;
      const menuOpen = chatMenuId === conv.id;

      return (
        <div
          key={conv.id}
          className={`group relative flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
            selected
              ? "bg-slate-200/80 dark:bg-slate-800/80 text-slate-950 dark:text-slate-50 font-medium"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/45 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          {isRenaming ? (
            <form
              className="flex-1 flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                store.renameConversation(conv.id, renameText);
                setRenamingChatId(null);
              }}
            >
              <input
                type="text"
                autoFocus
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                onBlur={() => {
                  if (renameText.trim()) store.renameConversation(conv.id, renameText);
                  setRenamingChatId(null);
                }}
                className="w-full rounded bg-white dark:bg-[#0b0f17] border border-cyan-500/50 px-1.5 py-0.5 text-xs focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                store.setActiveConversationId(conv.id);
                store.setActiveSection("chat");
                if (closeMobile) setMobileMenuOpen(false);
              }}
              className="flex-1 text-left min-w-0 flex flex-col gap-0.5"
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="truncate">
                  {conv.pinned ? "★ " : ""}
                  {conv.title}
                </span>
                <span className="text-[10px] text-slate-400/70 group-hover:text-slate-400 shrink-0 tabular-nums transition-colors">
                  {getChatRemainingLabel(conv)}
                </span>
              </div>
              {snippet ? (
                <span className="truncate text-[10px] text-slate-400">{snippet}</span>
              ) : null}
            </button>
          )}

          {/* Three-dot action button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setChatMenuId(menuOpen ? null : conv.id);
            }}
            className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700/70 transition-opacity shrink-0 ${
              menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
            aria-label="Chat options"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>

          {menuOpen ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-1 top-8 z-40 w-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1 shadow-xl text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  setChatMenuId(null);
                  setRenamingChatId(conv.id);
                  setRenameText(conv.title);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                Rename
              </button>
              <button
                type="button"
                onClick={() => {
                  setChatMenuId(null);
                  store.togglePinConversation(conv.id);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Pin className="h-3.5 w-3.5 text-slate-400" />
                {conv.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setChatMenuId(null);
                  store.setActiveConversationId(conv.id);
                  setExportModal({ open: true, scope: "current" });
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 text-slate-400" />
                Export chat...
              </button>

              <div className="my-1 border-t border-slate-200/80 dark:border-slate-800/80" />
              <div className="px-2.5 py-1 text-[10px] font-medium text-slate-400 flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Auto-delete
              </div>
              {[
                { label: "3 days", value: 3 },
                { label: "7 days", value: 7 },
                { label: "30 days", value: 30 },
                { label: "Keep forever", value: null },
              ].map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => {
                    store.setConversationRetention(conv.id, opt.value);
                    setChatMenuId(null);
                  }}
                  className={`w-full text-left rounded-lg px-2.5 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 ${
                    (conv.retentionDays === undefined ? 3 : conv.retentionDays) === opt.value
                      ? "text-emerald-500 font-medium"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              <div className="my-1 border-t border-slate-200/80 dark:border-slate-800/80" />
              <button
                type="button"
                onClick={() => {
                  setChatMenuId(null);
                  requestDeleteChat(conv.id);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          ) : null}
        </div>
      );
    });
  };

  const dev = APP_CONFIG.developer;

  if (isQuickMiniWindow) {
    return (
      <div
        className={`h-[100dvh] w-full overflow-hidden flex flex-col bg-[#f8fafc] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 antialiased border border-slate-200 dark:border-slate-800 ${
          store.reducedMotion ? "motion-reduce" : ""
        }`}
      >
        <div
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
          className="h-9 px-3 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800/70 bg-white dark:bg-[#101622] shrink-0 select-none"
        >
          <div className="flex items-center gap-2">
            <BrandIcon className="h-5 w-5" />
            <span className="text-xs font-semibold">{APP_CONFIG.name} Quick Ask</span>
            <span className="text-[10px] text-slate-400">(Alt+Space)</span>
          </div>
          <div
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
            className="flex items-center gap-1"
          >
            <button
              type="button"
              onClick={store.openMainWindow}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] hover:text-cyan-400"
            >
              Main Window
            </button>
            <button
              type="button"
              onClick={store.winClose}
              className="rounded-md p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
              aria-label="Close Quick Ask"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <ChatView
          store={store}
          onOpenExport={() => setExportModal({ open: true, scope: "current" })}
          onRequestDeleteChat={requestDeleteChat}
        />
      </div>
    );
  }

  return (
    <div
      className={`h-[100dvh] w-full overflow-hidden flex flex-col bg-[#f8fafc] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 antialiased ${
        store.reducedMotion ? "motion-reduce" : ""
      }`}
    >
      {/* Integrated Frameless Desktop Titlebar */}
      {platform === "desktop" && store.hasDesktopWindowControls ? (
        <div
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
          className="hidden md:flex h-9 shrink-0 items-center justify-between px-3 border-b border-slate-200/70 dark:border-slate-800/70 bg-white dark:bg-[#0d121d] select-none"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              title={sidebarCollapsed ? "Show sidebar (Ctrl+B)" : "Hide sidebar (Ctrl+B)"}
              aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <BrandIcon className="h-5 w-5" />
            <span className="text-xs font-semibold tracking-tight">{APP_CONFIG.name}</span>
            <span className="text-[10px] text-slate-400">v{APP_CONFIG.version}</span>
          </div>

          <button
            type="button"
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
            onClick={() => setCommandPaletteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-1 text-[11px] text-slate-400 hover:text-slate-200 hover:border-cyan-500/40 transition-colors"
          >
            <Command className="h-3 w-3" />
            <span>Command Palette</span>
            <kbd className="text-[10px] text-slate-500">Ctrl+Shift+P</kbd>
          </button>

          <div
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
            className="flex items-center gap-1"
          >
            <button
              type="button"
              onClick={store.winMinimize}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              aria-label="Minimize window"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void store.winMaximize()}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              aria-label="Maximize window"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={store.winClose}
              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
              aria-label="Close window"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex-1 min-h-0 w-full flex flex-col md:flex-row overflow-hidden">
        {/* Resizable & Collapsible Desktop Sidebar */}
        {!sidebarCollapsed ? (
          <aside
            aria-label="Workspace sidebar"
            style={{ width: `${store.sidebarWidth}px` }}
            className="hidden md:flex shrink-0 flex-col bg-white dark:bg-[#101622] relative select-none"
          >
            {/* Brand Header (only when desktop frameless bar is hidden, e.g. Web or tests) */}
            {!(platform === "desktop" && store.hasDesktopWindowControls) ? (
              <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-slate-200/70 dark:border-slate-800/70">
                <button
                  type="button"
                  onClick={() => store.setActiveSection("chat")}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <BrandIcon className="h-7 w-7 shrink-0" />
                  <span className="text-[13px] font-semibold tracking-tight truncate">
                    {APP_CONFIG.name}
                  </span>
                </button>
                <span className="text-[10px] font-medium text-slate-400">
                  v{APP_CONFIG.version}
                </span>
              </div>
            ) : null}

            {/* New Chat Action */}
            <div className="px-3 pt-3 pb-2">
              <button
                type="button"
                onClick={() => store.createNewChat()}
                title="New chat (Ctrl+N)"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-slate-950 font-medium text-xs px-3 py-2 transition-colors shadow-xs"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" />
                <span>New chat</span>
              </button>
            </div>

            {/* Search + Compact Chat History */}
            <div className="flex-1 min-h-0 flex flex-col px-3 pb-2">
              <label className="relative block mb-2">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Search (Ctrl+K)"
                  aria-label="Search chats"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] pl-8 pr-2.5 py-1.5 text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
                />
              </label>
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  History
                </span>
                {store.conversations.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setExportModal({ open: true, scope: "all" })}
                    title="Export conversations"
                    className="text-[10px] text-slate-400 hover:text-cyan-400 transition-colors"
                  >
                    Export
                  </button>
                ) : null}
              </div>
              <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">{renderChatList()}</div>
            </div>

            {/* Compact 1-Line Navigation Bar */}
            <nav
              aria-label="Workspace sections"
              className="px-2.5 py-1.5 border-t border-slate-200/70 dark:border-slate-800/70 grid grid-cols-3 gap-1"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = store.activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => store.setActiveSection(item.id)}
                    aria-label={item.label}
                    title={
                      item.id === "connections"
                        ? `${item.label} (${store.connections.length})`
                        : item.label
                    }
                    className={`relative flex items-center justify-center rounded-lg py-2 transition-colors ${
                      active
                        ? "bg-slate-200/80 dark:bg-slate-800 text-slate-950 dark:text-slate-50"
                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/45 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.id === "connections" && store.connections.length > 0 ? (
                      <span className="ml-1 rounded-full bg-slate-200/90 dark:bg-slate-700/90 px-1.5 py-0.2 text-[10px] font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                        {store.connections.length}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Compact 1-Line Bottom Bar: Social Links + Theme Mode Toggle (no profile name) */}
            <div className="px-2.5 py-2 border-t border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5">
                <a
                  href={dev.github}
                  target="_blank"
                  rel="noreferrer"
                  title={`GitHub (${dev.githubHandle})`}
                  aria-label="Developer GitHub"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <GitHubIcon className="h-3.5 w-3.5" />
                </a>
                <a
                  href={dev.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  title={`LinkedIn (${dev.linkedinHandle})`}
                  aria-label="Developer LinkedIn"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LinkedInIcon className="h-3.5 w-3.5" />
                </a>
                <a
                  href={dev.telegram}
                  target="_blank"
                  rel="noreferrer"
                  title={`Telegram (${dev.telegramHandle})`}
                  aria-label="Developer Telegram"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <TelegramIcon className="h-3.5 w-3.5" />
                </a>
                <a
                  href={dev.instagram}
                  target="_blank"
                  rel="noreferrer"
                  title={`Instagram (${dev.instagramHandle})`}
                  aria-label="Developer Instagram"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <InstagramIcon className="h-3.5 w-3.5" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => store.setTheme(store.theme === "dark" ? "light" : "dark")}
                aria-label="Toggle theme"
                title={store.theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {store.theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-cyan-600" />
                )}
              </button>
            </div>

            {/* Stretchable Drag Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize sidebar"
              onMouseDown={() => {
                isResizingRef.current = true;
                document.body.style.cursor = "col-resize";
                document.body.style.userSelect = "none";
              }}
              onDoubleClick={() => store.setSidebarWidth(256, true)}
              className="absolute top-0 right-0 bottom-0 w-1 cursor-col-resize border-r border-slate-200/80 dark:border-slate-800/80 hover:border-cyan-500/60 hover:bg-cyan-500/15 transition-colors z-20"
            />
          </aside>
        ) : null}

        {/* Mobile Top Header (with Android safe-area inset support) */}
        <header className="flex md:hidden items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3.5 pb-2.5 pt-[max(0.85rem,env(safe-area-inset-top))] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BrandIcon className="h-6 w-6 shrink-0" />
            <span className="text-sm font-semibold tracking-tight truncate">{APP_CONFIG.name}</span>
          </div>
          <button
            type="button"
            onClick={() => store.createNewChat()}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-medium text-slate-950 shrink-0"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div className="w-[min(19rem,84vw)] bg-white dark:bg-[#101622] border-r border-slate-200 dark:border-slate-800 px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(0.95rem,env(safe-area-inset-bottom))] flex flex-col gap-2.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <BrandIcon className="h-6 w-6 shrink-0" />
                  <span className="text-sm font-semibold truncate">{APP_CONFIG.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close drawer"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <label className="relative block">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="search"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Search chats..."
                  aria-label="Search chats mobile"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] pl-8 pr-2.5 py-1.5 text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
                />
              </label>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
                {renderChatList(true)}
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 grid grid-cols-3 gap-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = store.activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        store.setActiveSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      aria-label={item.label}
                      className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-medium ${
                        active
                          ? "bg-slate-200 dark:bg-slate-800 text-slate-950 dark:text-slate-50"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.id === "connections" && store.connections.length > 0 ? (
                        <span className="rounded-full bg-slate-200 dark:bg-slate-700 px-1.5 text-[10px] tabular-nums">
                          {store.connections.length}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <a
                    href={dev.github}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Developer GitHub"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100"
                  >
                    <GitHubIcon className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={dev.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Developer LinkedIn"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100"
                  >
                    <LinkedInIcon className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={dev.telegram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Developer Telegram"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100"
                  >
                    <TelegramIcon className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={dev.instagram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Developer Instagram"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100"
                  >
                    <InstagramIcon className="h-3.5 w-3.5" />
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => store.setTheme(store.theme === "dark" ? "light" : "dark")}
                  aria-label="Toggle theme mobile"
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-500"
                >
                  {store.theme === "dark" ? (
                    <Sun className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-cyan-600" />
                  )}
                </button>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close overlay"
              className="flex-1 bg-black/40"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        ) : null}

        {/* Main Content */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
          {renderSection()}

          {store.toastMessage ? (
            <div
              role="status"
              className="fixed bottom-4 right-4 z-50 rounded-xl border border-slate-700/70 bg-slate-900 text-slate-100 px-3.5 py-2 text-xs shadow-lg"
            >
              {store.toastMessage}
            </div>
          ) : null}
        </main>
      </div>

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        store={store}
        onOpenProjects={() => setProjectsModalOpen(true)}
        onToggleArena={() => store.setArenaModeEnabled((v) => !v)}
      />
      <ProjectWorkspaceModal
        open={projectsModalOpen}
        onClose={() => setProjectsModalOpen(false)}
        store={store}
      />

      <CompatibilityModal
        open={store.compatPrompt.open}
        targetModel={store.compatPrompt.targetModel}
        warnings={store.compatPrompt.warnings}
        actionLabel={store.compatPrompt.actionLabel}
        onCancel={store.closeCompatPrompt}
      />
      <ExportChatModal
        open={exportModal.open}
        onClose={() => setExportModal((prev) => ({ ...prev, open: false }))}
        store={store}
        initialScope={exportModal.scope}
      />
      {clearConfirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Clear all chat history?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This removes all {store.conversations.length} conversations and their messages
                  from local storage. API connections and settings remain intact.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  store.clearAllConversations();
                  setClearConfirmOpen(false);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-medium text-white"
              >
                Clear history
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {pendingDeleteChatId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <Trash2 className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Delete conversation?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This conversation and its messages will be deleted from this device.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteChatId(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  store.deleteConversation(pendingDeleteChatId);
                  setPendingDeleteChatId(null);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-medium text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <ProfileLoginModal store={store} />
    </div>
  );
}
