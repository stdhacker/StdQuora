import React, { useMemo, useState } from "react";
import {
  ArchiveRestore,
  BarChart3,
  BookMarked,
  Brain,
  Columns2,
  FileDiff,
  FlaskConical,
  FolderKanban,
  KeyRound,
  MessageSquarePlus,
  Moon,
  Search,
  Settings,
  Sun,
  Workflow,
  X,
} from "lucide-react";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";

interface CommandAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  store,
  onOpenProjects,
  onToggleArena,
}: {
  open: boolean;
  onClose: () => void;
  store: WorkspaceStore;
  onOpenProjects: () => void;
  onToggleArena?: () => void;
}): React.ReactElement | null {
  const [query, setQuery] = useState("");

  const actions = useMemo<CommandAction[]>(() => {
    const base: CommandAction[] = [
      {
        id: "new-chat",
        label: "New chat",
        category: "Chat",
        shortcut: "Ctrl+N",
        icon: MessageSquarePlus,
        run: () => store.createNewChat(),
      },
      {
        id: "toggle-arena",
        label: "Toggle Compare (Arena Mode)",
        category: "Chat",
        icon: Columns2,
        run: () => {
          store.setActiveSection("chat");
          onToggleArena?.();
        },
      },
      {
        id: "open-prompts",
        label: "Open Prompt Library",
        category: "Productivity",
        icon: BookMarked,
        run: () => {
          store.setActiveSection("chat");
          (window as unknown as { __stdqPendingModal?: string }).__stdqPendingModal = "prompts";
          window.dispatchEvent(new CustomEvent("stdquora:open-modal", { detail: "prompts" }));
        },
      },
      {
        id: "open-workflow",
        label: "Open Workflow Runner",
        category: "Productivity",
        icon: Workflow,
        run: () => {
          store.setActiveSection("chat");
          (window as unknown as { __stdqPendingModal?: string }).__stdqPendingModal = "workflow";
          window.dispatchEvent(new CustomEvent("stdquora:open-modal", { detail: "workflow" }));
        },
      },
      {
        id: "open-research",
        label: "Open Research Mode (Model-Only Brief)",
        category: "Productivity",
        icon: FlaskConical,
        run: () => {
          store.setActiveSection("chat");
          (window as unknown as { __stdqPendingModal?: string }).__stdqPendingModal = "research";
          window.dispatchEvent(new CustomEvent("stdquora:open-modal", { detail: "research" }));
        },
      },
      {
        id: "open-diff",
        label: "Open Code Diff Preview",
        category: "Productivity",
        icon: FileDiff,
        run: () => {
          store.setActiveSection("chat");
          (window as unknown as { __stdqPendingModal?: string }).__stdqPendingModal = "diff";
          window.dispatchEvent(new CustomEvent("stdquora:open-modal", { detail: "diff" }));
        },
      },
      {
        id: "open-projects",
        label: "Open Project Workspaces & Knowledge Graph",
        category: "Memory",
        icon: FolderKanban,
        run: () => {
          store.setActiveSection("chat");
          onOpenProjects();
        },
      },
      {
        id: "nav-keys",
        label: "Go to API Keys & Connections",
        category: "Navigation",
        icon: KeyRound,
        run: () => store.setActiveSection("connections"),
      },
      {
        id: "nav-usage",
        label: "Go to Usage Intelligence & Analytics",
        category: "Navigation",
        icon: BarChart3,
        run: () => store.setActiveSection("usage"),
      },
      {
        id: "nav-settings",
        label: "Go to Settings",
        category: "Navigation",
        icon: Settings,
        run: () => store.setActiveSection("settings"),
      },
      {
        id: "snapshot-db",
        label: "Create SQLite Backup Snapshot",
        category: "Storage",
        icon: ArchiveRestore,
        run: () => void store.createDatabaseSnapshot(),
      },
      {
        id: "toggle-theme",
        label: `Switch to ${store.theme === "dark" ? "Light" : "Dark"} theme`,
        category: "Appearance",
        icon: store.theme === "dark" ? Sun : Moon,
        run: () => store.setTheme(store.theme === "dark" ? "light" : "dark"),
      },
      {
        id: "toggle-memory",
        label: `${store.settings.memoryEnabled !== false ? "Disable" : "Enable"} Provider-Independent Memory`,
        category: "Memory",
        icon: Brain,
        run: () => store.updateSettings({ memoryEnabled: store.settings.memoryEnabled === false }),
      },
    ];

    const chatActions: CommandAction[] = store.conversations.slice(0, 12).map((c) => ({
      id: `conv:${c.id}`,
      label: `Open chat: ${c.title}`,
      category: "Recent Chats",
      icon: Search,
      run: () => {
        store.setActiveConversationId(c.id);
        store.setActiveSection("chat");
      },
    }));

    return [...base, ...chatActions];
  }, [onOpenProjects, onToggleArena, store]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q),
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-xs pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] shadow-2xl overflow-hidden text-xs"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered[0]) {
                e.preventDefault();
                filtered[0].run();
                setQuery("");
                onClose();
              }
            }}
            placeholder="Type a command or search chats... (Ctrl+Shift+P)"
            className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-slate-200"
            aria-label="Close palette"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-slate-400">No matching commands.</p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    setQuery("");
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800/75 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-slate-400">{item.category}</span>
                    {item.shortcut ? (
                      <kbd className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">
                        {item.shortcut}
                      </kbd>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
