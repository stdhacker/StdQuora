import React, { useEffect, useState } from "react";
import { PROVIDER_REGISTRY } from "@std-quora/providers";
import { APP_CONFIG, type AiMode } from "@std-quora/shared";
import {
  AlertTriangle,
  ArchiveRestore,
  Brain,
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  Info,
  MessageSquare,
  Palette,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  Upload,
} from "lucide-react";
import type { BackupPreviewSummary, WorkspaceStore } from "../state/useWorkspaceStore.ts";
import { MemoryInspectorSection } from "../components/MemoryInspectorSection.tsx";
import { ToggleSwitch } from "../components/ToggleSwitch.tsx";

type SettingsCategory =
  | "general"
  | "appearance"
  | "chat"
  | "routing"
  | "memory"
  | "usage"
  | "privacy"
  | "backup"
  | "application";

const CATEGORIES: Array<{ id: SettingsCategory; label: string; icon: typeof Sliders }> = [
  { id: "general", label: "General", icon: Sliders },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "routing", label: "Smart Routing", icon: Cpu },
  { id: "memory", label: "Memory & Context", icon: Brain },
  { id: "usage", label: "Usage & Alerts", icon: RefreshCw },
  { id: "privacy", label: "Privacy & Data", icon: Shield },
  { id: "backup", label: "Backup & Restore", icon: ArchiveRestore },
  { id: "application", label: "App & Updates", icon: Info },
];

export function SettingsView({
  store,
  platform,
  onOpenExportAll,
  onRequestClearHistory,
}: {
  store: WorkspaceStore;
  platform: "web" | "desktop" | "mobile";
  onOpenExportAll: () => void;
  onRequestClearHistory: () => void;
}): React.ReactElement {
  const [category, setCategory] = useState<SettingsCategory>("general");
  const [nameInput, setNameInput] = useState(store.profile?.displayName ?? "");

  // Privacy confirmations
  const [confirmClearUsage, setConfirmClearUsage] = useState(false);
  const [confirmResetPrefs, setConfirmResetPrefs] = useState(false);

  // Backup state
  const [backupIncludeSecrets, setBackupIncludeSecrets] = useState(false);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupExportError, setBackupExportError] = useState<string | null>(null);
  const [backupCreating, setBackupCreating] = useState(false);

  // Restore state
  const [restorePreview, setRestorePreview] = useState<BackupPreviewSummary | null>(null);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [restorePassword, setRestorePassword] = useState("");
  const [confirmReplaceData, setConfirmReplaceData] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);

  // Updates & diagnostics state
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateState, setUpdateState] = useState<{
    status: string;
    latestVersion?: string;
    releaseNotes?: string | null;
    downloadUrl?: string | null;
    checksumManifestUrl?: string | null;
    message?: string;
  } | null>(null);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [downloadedVersion, setDownloadedVersion] = useState<string | null>(null);
  const [askRestartInstall, setAskRestartInstall] = useState(false);

  // Custom Persona builder state
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [newPersonaName, setNewPersonaName] = useState("");
  const [newPersonaDesc, setNewPersonaDesc] = useState("");
  const [newPersonaPrompt, setNewPersonaPrompt] = useState("");
  const [diagnostics, setDiagnostics] = useState<{
    appVersion: string;
    electronVersion: string;
    nodeVersion: string;
    platform: string;
    arch?: string;
    storageMode?: string;
    storageWarning?: string | null;
    globalShortcutRegistered?: boolean;
    dataDir: string;
    logsDir: string;
    sqliteDbSizeBytes?: number;
    sqliteSchemaVersion?: number;
    sqliteIntegrityStatus?: string;
    sqliteBackupCount?: number;
  } | null>(null);
  const [loginItem, setLoginItem] = useState<{ openAtLogin: boolean; supported: boolean }>({
    openAtLogin: false,
    supported: false,
  });

  useEffect(() => {
    setNameInput(store.profile?.displayName ?? "");
  }, [store.profile?.displayName]);

  useEffect(() => {
    if (category === "general" && platform === "desktop") {
      void store.getLoginItemSettings().then(setLoginItem);
    }
    if (category === "privacy" || category === "application") {
      void store.getDiagnostics().then((d) => {
        if (d) setDiagnostics(d as typeof diagnostics);
      });
    }
  }, [category, platform, store]);

  const s = store.settings;

  const handleSaveName = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    void store.saveLocalProfileName(nameInput.trim());
  };

  const togglePreferredProvider = (pid: string): void => {
    const curr = s.preferredProviders ?? [];
    const next = curr.includes(pid) ? curr.filter((x) => x !== pid) : [...curr, pid];
    store.updateSettings({ preferredProviders: next });
  };

  const toggleExcludedModel = (mid: string): void => {
    const curr = s.excludedModelIds ?? [];
    const next = curr.includes(mid) ? curr.filter((x) => x !== mid) : [...curr, mid];
    store.updateSettings({ excludedModelIds: next });
  };

  const toggleExcludedConn = (cid: string): void => {
    const curr = s.excludedConnectionIds ?? [];
    const next = curr.includes(cid) ? curr.filter((x) => x !== cid) : [...curr, cid];
    store.updateSettings({ excludedConnectionIds: next });
  };

  const handleCreateBackup = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBackupExportError(null);
    setBackupCreating(true);
    try {
      const payload = await store.createWorkspaceBackup({
        includeCredentials: backupIncludeSecrets,
        password: backupIncludeSecrets ? backupPassword : undefined,
      });
      const filename = `stdquora-backup-${new Date().toISOString().slice(0, 10)}.stdq-backup.json`;
      await store.saveExportedDocument({
        defaultFilename: filename,
        format: "json",
        content: payload,
      });
      setBackupPassword("");
    } catch (err) {
      setBackupExportError(err instanceof Error ? err.message : "Failed to create backup.");
    } finally {
      setBackupCreating(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setRestoreFeedback(null);
    setConfirmReplaceData(false);
    const raw = await file.text();
    const preview = store.previewWorkspaceBackup(raw);
    setRestorePreview(preview);
  };

  const handleRunRestore = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!restorePreview?.valid) return;
    if (restoreMode === "replace" && !confirmReplaceData) {
      setConfirmReplaceData(true);
      return;
    }
    setRestoreBusy(true);
    setRestoreFeedback(null);
    try {
      await store.restoreWorkspaceBackup(
        restorePreview,
        restoreMode,
        restorePassword.trim() || undefined,
      );
      setRestorePreview(null);
      setRestorePassword("");
      setConfirmReplaceData(false);
      setRestoreFeedback(`Restore completed (${restoreMode} mode).`);
    } catch (err) {
      setRestoreFeedback(err instanceof Error ? err.message : "Restore failed.");
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleCheckUpdates = async (): Promise<void> => {
    setUpdateChecking(true);
    setDownloadedVersion(null);
    setAskRestartInstall(false);
    try {
      const res = await store.checkForUpdates();
      setUpdateState(res as typeof updateState);
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleDownloadUpdate = async (): Promise<void> => {
    if (!updateState?.downloadUrl || !updateState.latestVersion) return;
    setDownloadingUpdate(true);
    try {
      const res = await store.downloadUpdate(
        updateState.downloadUrl,
        updateState.checksumManifestUrl,
        updateState.latestVersion,
      );
      if (res.ok) {
        setDownloadedVersion(updateState.latestVersion);
        setAskRestartInstall(true);
        store.notify(res.message ?? "Verified update downloaded.");
      } else {
        store.notify(res.message ?? "Update download failed.");
      }
    } finally {
      setDownloadingUpdate(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      {/* Category Sidebar */}
      <aside className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/70 dark:border-slate-800/70 bg-white/50 dark:bg-[#0e1420] p-3 flex md:flex-col gap-1 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? "bg-slate-200/80 dark:bg-slate-800/80 text-slate-950 dark:text-slate-50"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/45"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-5 md:p-8">
        <div className="max-w-3xl space-y-6">
          {/* GENERAL */}
          {category === "general" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">General</h2>
                <p className="text-xs text-slate-500">
                  Local profile, startup behavior, and workspace preferences.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <form onSubmit={handleSaveName} className="flex flex-col sm:flex-row gap-2">
                  <label className="flex-1 space-y-1">
                    <span className="font-medium">Profile name</span>
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>
                  <button
                    type="submit"
                    className="self-end rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-medium text-slate-950"
                  >
                    Save
                  </button>
                </form>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <label className="block space-y-1 max-w-xs">
                    <span className="font-medium">Default startup page</span>
                    <select
                      value={s.startupSection ?? "chat"}
                      onChange={(e) =>
                        store.updateSettings({
                          startupSection: e.target.value as
                            "chat" | "connections" | "usage" | "settings",
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="chat">Chat</option>
                      <option value="connections">API Keys</option>
                      <option value="usage">Usage</option>
                      <option value="settings">Settings</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <div className="flex items-center justify-between gap-3">
                    <span>Restore previous session on launch</span>
                    <ToggleSwitch
                      label="Restore previous session on launch"
                      checked={s.restorePreviousSession !== false}
                      onChange={(next) => store.updateSettings({ restorePreviousSession: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Confirm before deleting conversations</span>
                    <ToggleSwitch
                      label="Confirm before deleting conversations"
                      checked={s.confirmBeforeDelete !== false}
                      onChange={(next) => store.updateSettings({ confirmBeforeDelete: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Spellcheck in chat composer</span>
                    <ToggleSwitch
                      label="Spellcheck in chat composer"
                      checked={s.spellcheck !== false}
                      onChange={(next) => store.updateSettings({ spellcheck: next })}
                    />
                  </div>
                  {platform === "desktop" && loginItem.supported ? (
                    <div className="flex items-center justify-between gap-3">
                      <span>Launch STD QUORA on Windows startup</span>
                      <ToggleSwitch
                        label="Launch STD QUORA on Windows startup"
                        checked={loginItem.openAtLogin}
                        onChange={(next) =>
                          void store.setLoginItemSettings(next).then(setLoginItem)
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </section>
            </div>
          ) : null}

          {/* APPEARANCE */}
          {category === "appearance" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Appearance</h2>
                <p className="text-xs text-slate-500">
                  Theme, typography scale, layout width, and motion.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium">Theme</span>
                    <select
                      value={s.theme}
                      onChange={(e) =>
                        store.setTheme(e.target.value as "dark" | "light" | "system")
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="dark">Dark</option>
                      <option value="light">Light</option>
                      <option value="system">System</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Accent colour</span>
                    <select
                      value={s.accentColor ?? "emerald"}
                      onChange={(e) =>
                        store.updateSettings({
                          accentColor: e.target.value as "emerald" | "cyan" | "blue" | "violet",
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="emerald">Emerald</option>
                      <option value="cyan">Cyan</option>
                      <option value="blue">Blue</option>
                      <option value="violet">Violet</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Font size</span>
                    <select
                      value={s.fontSize ?? "md"}
                      onChange={(e) =>
                        store.updateSettings({ fontSize: e.target.value as "sm" | "md" | "lg" })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="sm">Small</option>
                      <option value="md">Medium (Default)</option>
                      <option value="lg">Large</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Chat density</span>
                    <select
                      value={s.density ?? "comfortable"}
                      onChange={(e) =>
                        store.updateSettings({
                          density: e.target.value as "compact" | "comfortable",
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Message column width</span>
                    <select
                      value={s.messageWidth ?? "standard"}
                      onChange={(e) =>
                        store.updateSettings({
                          messageWidth: e.target.value as "narrow" | "standard" | "wide",
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="narrow">Narrow</option>
                      <option value="standard">Standard</option>
                      <option value="wide">Wide</option>
                    </select>
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <span>Reduced motion</span>
                  <ToggleSwitch
                    label="Reduced motion"
                    checked={s.reducedMotion}
                    onChange={(next) => store.setReducedMotion(next)}
                  />
                </div>

                {/* Live Preview */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/70 space-y-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Live preview ({s.density ?? "comfortable"} · {s.messageWidth ?? "standard"} ·{" "}
                    {s.fontSize ?? "md"})
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0b0f17] p-3.5 space-y-2.5">
                    <div className="flex justify-end">
                      <span className="rounded-xl bg-slate-200 dark:bg-[#151c2c] px-3 py-1.5 text-xs">
                        Summarize this architecture diff cleanly.
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      Assistant responses render cleanly without bulky borders, adapting
                      automatically to your chosen typography scale and density.
                    </div>
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {/* CHAT */}
          {category === "chat" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Chat</h2>
                <p className="text-xs text-slate-500">
                  Composer controls, display metadata, and default mode.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium">Default chat mode</span>
                    <select
                      value={s.defaultMode}
                      onChange={(e) => store.setDefaultMode(e.target.value as AiMode)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="smart">Smart</option>
                      <option value="low">Low</option>
                      <option value="manual">Manual</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Default model (Manual mode)</span>
                    <select
                      value={s.defaultModelId ?? ""}
                      onChange={(e) =>
                        store.updateSettings({ defaultModelId: e.target.value || null })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="">First active model</option>
                      {store.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName} ({m.providerId})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <div className="flex items-center justify-between gap-3">
                    <span>Press Enter to send (Shift+Enter for new line)</span>
                    <ToggleSwitch
                      label="Press Enter to send"
                      checked={s.enterToSend !== false}
                      onChange={(next) => store.updateSettings({ enterToSend: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Auto-scroll to latest message</span>
                    <ToggleSwitch
                      label="Auto-scroll to latest message"
                      checked={s.autoScroll !== false}
                      onChange={(next) => store.updateSettings({ autoScroll: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Show message timestamps</span>
                    <ToggleSwitch
                      label="Show message timestamps"
                      checked={Boolean(s.showTimestamps)}
                      onChange={(next) => store.updateSettings({ showTimestamps: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Show model name under assistant messages</span>
                    <ToggleSwitch
                      label="Show model name under assistant messages"
                      checked={s.showModelInfo !== false}
                      onChange={(next) => store.updateSettings({ showModelInfo: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Stream responses token-by-token</span>
                    <ToggleSwitch
                      label="Stream responses token-by-token"
                      checked={s.streamResponses !== false}
                      onChange={(next) => store.updateSettings({ streamResponses: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Auto-title conversations from first prompt</span>
                    <ToggleSwitch
                      label="Auto-title conversations from first prompt"
                      checked={s.autoTitleConversations !== false}
                      onChange={(next) => store.updateSettings({ autoTitleConversations: next })}
                    />
                  </div>
                </div>
              </section>

              {/* Personas & Custom Roles */}
              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium">System Personas</h3>
                    <p className="text-[11px] text-slate-500">
                      STD QUORA core identity stays active across all providers; choose or create
                      task-focused personas.
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {store.allPersonas.map((p) => {
                    const isActive = (s.activePersonaId ?? "default") === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2 py-2.5 px-1.5 ${
                          isActive ? "bg-emerald-500/5 rounded-lg" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium truncate">{p.name}</span>
                            {p.isBuiltIn ? (
                              <span className="text-[10px] text-slate-400">Built-in</span>
                            ) : (
                              <span className="text-[10px] text-cyan-500">Custom</span>
                            )}
                          </div>
                          {p.description ? (
                            <p className="text-[11px] text-slate-500 truncate">{p.description}</p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => store.setConversationPersona(p.id)}
                            className={`rounded-lg border px-2 py-1 text-[11px] ${
                              isActive
                                ? "border-emerald-500/40 text-emerald-500"
                                : "border-slate-200 dark:border-slate-700 hover:border-cyan-500/40"
                            }`}
                          >
                            {isActive ? "Default" : "Set default"}
                          </button>
                          <button
                            type="button"
                            onClick={() => store.duplicatePersona(p.id)}
                            title="Duplicate persona"
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] hover:border-cyan-500/40"
                          >
                            Duplicate
                          </button>
                          {!p.isBuiltIn ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPersonaId(p.id);
                                  setNewPersonaName(p.name);
                                  setNewPersonaDesc(p.description);
                                  setNewPersonaPrompt(p.systemPrompt);
                                }}
                                title="Edit persona"
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] hover:border-cyan-500/40"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingPersonaId === p.id) {
                                    setEditingPersonaId(null);
                                    setNewPersonaName("");
                                    setNewPersonaDesc("");
                                    setNewPersonaPrompt("");
                                  }
                                  store.deleteCustomPersona(p.id);
                                }}
                                title="Delete persona"
                                className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editingPersonaId) {
                      const ok = store.updateCustomPersona(editingPersonaId, {
                        name: newPersonaName,
                        description: newPersonaDesc,
                        systemPrompt: newPersonaPrompt,
                      });
                      if (ok) {
                        setEditingPersonaId(null);
                        setNewPersonaName("");
                        setNewPersonaDesc("");
                        setNewPersonaPrompt("");
                      }
                      return;
                    }
                    const created = store.addCustomPersona({
                      name: newPersonaName,
                      description: newPersonaDesc,
                      systemPrompt: newPersonaPrompt,
                    });
                    if (created) {
                      setNewPersonaName("");
                      setNewPersonaDesc("");
                      setNewPersonaPrompt("");
                    }
                  }}
                  className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">
                      {editingPersonaId ? "Edit custom persona" : "Add custom persona"}
                    </span>
                    {editingPersonaId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPersonaId(null);
                          setNewPersonaName("");
                          setNewPersonaDesc("");
                          setNewPersonaPrompt("");
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-200"
                      >
                        Cancel edit
                      </button>
                    ) : null}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={newPersonaName}
                      onChange={(e) => setNewPersonaName(e.target.value)}
                      placeholder="Persona name (e.g. Security Auditor)"
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-1.5"
                    />
                    <input
                      type="text"
                      value={newPersonaDesc}
                      onChange={(e) => setNewPersonaDesc(e.target.value)}
                      placeholder="Short description (optional)"
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-1.5"
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={newPersonaPrompt}
                    onChange={(e) => setNewPersonaPrompt(e.target.value)}
                    placeholder="Instructions for how models should behave in this persona..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-1.5 resize-y"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-[11px] font-medium text-slate-950"
                  >
                    {editingPersonaId ? "Update persona" : "Save persona"}
                  </button>
                </form>
              </section>
            </div>
          ) : null}

          {/* SMART ROUTING */}
          {category === "routing" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Smart Routing</h2>
                <p className="text-xs text-slate-500">
                  Controls failover, provider priority, retry bounds, and exclusions without
                  rotating keys to bypass provider limits.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span>Enable Smart quota-aware routing</span>
                    <ToggleSwitch
                      label="Enable Smart quota-aware routing"
                      checked={s.smartRoutingEnabled !== false}
                      onChange={(next) => store.updateSettings({ smartRoutingEnabled: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Automatic failover to healthy independent accounts/providers</span>
                    <ToggleSwitch
                      label="Automatic failover to healthy independent accounts/providers"
                      checked={s.automaticFailover !== false}
                      onChange={(next) => store.updateSettings({ automaticFailover: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Allow Manual mode fallback on outage</span>
                    <ToggleSwitch
                      label="Allow Manual mode fallback on outage"
                      checked={s.allowManualFallback}
                      onChange={(next) => store.setAllowManualFallback(next)}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <label className="space-y-1">
                    <span className="font-medium">Priority bias</span>
                    <select
                      value={s.qualityPriority}
                      onChange={(e) =>
                        store.setQualityPriority(e.target.value as "balanced" | "quality" | "speed")
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    >
                      <option value="balanced">Balanced</option>
                      <option value="quality">Quality</option>
                      <option value="speed">Speed</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Max retries</span>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={s.maxRetries ?? 2}
                      onChange={(e) =>
                        store.updateSettings({
                          maxRetries: Math.min(5, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Timeout (seconds)</span>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={Math.round((s.requestTimeoutMs ?? 60000) / 1000)}
                      onChange={(e) =>
                        store.updateSettings({
                          requestTimeoutMs:
                            Math.min(180, Math.max(5, Number(e.target.value) || 60)) * 1000,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>
                </div>

                {/* Preferred Providers */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2">
                  <span className="font-medium block">Preferred providers</span>
                  <div className="flex flex-wrap gap-2">
                    {PROVIDER_REGISTRY.map((p) => {
                      const active = (s.preferredProviders ?? []).includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => togglePreferredProvider(p.id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                            active
                              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-500 font-medium"
                              : "border-slate-200 dark:border-slate-800 text-slate-500"
                          }`}
                        >
                          {p.displayName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Excluded Connections */}
                {store.connections.length > 0 ? (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2">
                    <span className="font-medium block">Excluded from Smart routing</span>
                    <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5">
                      {store.connections.map((c) => {
                        const excluded = (s.excludedConnectionIds ?? []).includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleExcludedConn(c.id)}
                            className={`rounded-lg border px-2 py-1 text-[11px] ${
                              excluded
                                ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                                : "border-slate-200 dark:border-slate-800 text-slate-500"
                            }`}
                          >
                            {excluded ? "Excluded: " : ""}
                            {c.accountIdentity ? `${c.accountIdentity} · ` : ""}
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {/* Excluded Models */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2">
                  <span className="font-medium block">Excluded models</span>
                  <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5">
                    {store.models.map((m) => {
                      const excluded = (s.excludedModelIds ?? []).includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleExcludedModel(m.id)}
                          className={`rounded-lg border px-2 py-1 text-[11px] ${
                            excluded
                              ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                              : "border-slate-200 dark:border-slate-800 text-slate-500"
                          }`}
                        >
                          {m.displayName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {/* MEMORY & CONTEXT */}
          {category === "memory" ? <MemoryInspectorSection store={store} /> : null}

          {/* USAGE & NOTIFICATIONS */}
          {category === "usage" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Usage & Notifications</h2>
                <p className="text-xs text-slate-500">
                  Telemetry collection, history retention, and quota warning alerts.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span>Track local token consumption</span>
                    <ToggleSwitch
                      label="Track local token consumption"
                      checked={s.trackTokens !== false}
                      onChange={(next) => store.updateSettings({ trackTokens: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Track request counts & latency</span>
                    <ToggleSwitch
                      label="Track request counts & latency"
                      checked={s.trackRequests !== false}
                      onChange={(next) => store.updateSettings({ trackRequests: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Automatic paced quota/health refresh</span>
                    <ToggleSwitch
                      label="Automatic paced quota/health refresh"
                      checked={Boolean(s.autoRefreshUsage)}
                      onChange={(next) => store.updateSettings({ autoRefreshUsage: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Notify on quota exhaustion</span>
                    <ToggleSwitch
                      label="Notify on quota exhaustion"
                      checked={s.notifyOnQuotaExhaustion !== false}
                      onChange={(next) => store.updateSettings({ notifyOnQuotaExhaustion: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Notify on connection auth/network failures</span>
                    <ToggleSwitch
                      label="Notify on connection auth/network failures"
                      checked={s.notifyOnConnectionFailure !== false}
                      onChange={(next) => store.updateSettings({ notifyOnConnectionFailure: next })}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <label className="space-y-1">
                    <span className="font-medium">Refresh interval (sec)</span>
                    <input
                      type="number"
                      min={30}
                      max={3600}
                      value={s.usageRefreshIntervalSec ?? 300}
                      onChange={(e) =>
                        store.updateSettings({
                          usageRefreshIntervalSec: Math.min(
                            3600,
                            Math.max(30, Number(e.target.value) || 300),
                          ),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">History retention (days)</span>
                    <input
                      type="number"
                      min={7}
                      max={365}
                      value={s.usageRetentionDays ?? 90}
                      onChange={(e) =>
                        store.updateSettings({
                          usageRetentionDays: Math.min(
                            365,
                            Math.max(7, Number(e.target.value) || 90),
                          ),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium">Low quota warning (%)</span>
                    <input
                      type="number"
                      min={5}
                      max={50}
                      value={s.lowQuotaWarningPct ?? 15}
                      onChange={(e) =>
                        store.updateSettings({
                          lowQuotaWarningPct: Math.min(
                            50,
                            Math.max(5, Number(e.target.value) || 15),
                          ),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>
                </div>
              </section>
            </div>
          ) : null}

          {/* PRIVACY & DATA */}
          {category === "privacy" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Privacy & Data</h2>
                <p className="text-xs text-slate-500">
                  Manage local chats, usage records, and encrypted credential storage.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <div className="space-y-1">
                  <div className="font-medium">Local Credential Storage</div>
                  <p className="text-[11px] text-slate-500">
                    Vault: <code>{store.vaultKind}</code> · Hardware backed:{" "}
                    {store.vaultHardwareBacked ? "Yes (OS DPAPI)" : "Device session"}
                    {diagnostics ? ` · Folder: ${diagnostics.dataDir}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <button
                    type="button"
                    onClick={onOpenExportAll}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export conversations (MD / TXT / PDF / JSON / HTML)
                  </button>
                  <button
                    type="button"
                    onClick={onRequestClearHistory}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 font-medium text-rose-500 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear chat history ({store.conversations.length})
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2">
                  <div className="font-medium">
                    Local usage history ({store.usageEvents.length} events)
                  </div>
                  {confirmClearUsage ? (
                    <div className="flex items-center gap-2">
                      <span className="text-rose-500">
                        Confirm clearing all tracked usage events?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          store.resetLocalEstimates();
                          setConfirmClearUsage(false);
                        }}
                        className="rounded-lg bg-rose-600 px-3 py-1 font-medium text-white"
                      >
                        Yes, clear usage
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearUsage(false)}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearUsage(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Clear local usage history
                    </button>
                  )}
                </div>
              </section>
            </div>
          ) : null}

          {/* BACKUP & RESTORE */}
          {category === "backup" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Backup & Restore</h2>
                <p className="text-xs text-slate-500">
                  Full versioned recovery snapshot of chats, settings, usage, and connection
                  metadata (separate from Export Chat).
                </p>
              </div>

              {/* Create Backup */}
              <form
                onSubmit={(e) => void handleCreateBackup(e)}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-3 text-xs"
              >
                <h3 className="text-sm font-medium">Create workspace backup</h3>
                <p className="text-[11px] text-slate-500">
                  Includes {store.conversations.length} conversations, {store.usageEvents.length}{" "}
                  usage events, preferences, smart routing rules, and {store.connections.length}{" "}
                  connection records.
                </p>

                <div className="flex items-start justify-between gap-3 pt-1">
                  <div>
                    <span className="font-medium block">
                      Include password-encrypted API credentials (optional)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Leave unchecked to exclude all API secrets cleanly. If enabled, credentials
                      are encrypted with AES-256-GCM + PBKDF2-SHA256 using a password never stored
                      by the app.
                    </span>
                  </div>
                  <ToggleSwitch
                    label="Include password-encrypted API credentials"
                    checked={backupIncludeSecrets}
                    onChange={setBackupIncludeSecrets}
                  />
                </div>

                {backupIncludeSecrets ? (
                  <label className="block space-y-1 max-w-sm">
                    <span className="font-medium">Backup encryption password (min 6 chars)</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={backupPassword}
                      onChange={(e) => setBackupPassword(e.target.value)}
                      placeholder="Enter backup password..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                    />
                  </label>
                ) : null}

                {backupExportError ? <p className="text-rose-500">{backupExportError}</p> : null}

                <button
                  type="submit"
                  disabled={backupCreating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-medium text-slate-950 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {backupCreating ? "Creating backup..." : "Save Workspace Backup (.json)"}
                </button>
              </form>

              {/* Restore Backup */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <h3 className="text-sm font-medium">Restore from backup</h3>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Select .stdq-backup.json file</span>
                  <input
                    type="file"
                    accept=".json,.stdq-backup.json"
                    onChange={(e) => void handleSelectRestoreFile(e)}
                    className="hidden"
                  />
                </label>

                {restorePreview ? (
                  restorePreview.valid ? (
                    <form
                      onSubmit={(e) => void handleRunRestore(e)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          Backup Preview (v{restorePreview.version})
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(restorePreview.createdAt).toLocaleString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                        <div>
                          Conversations: <strong>{restorePreview.conversationCount}</strong> (
                          {restorePreview.duplicateConversationCount} duplicates)
                        </div>
                        <div>
                          Messages: <strong>{restorePreview.messageCount}</strong>
                        </div>
                        <div>
                          Connections: <strong>{restorePreview.connectionCount}</strong> (
                          {restorePreview.duplicateConnectionCount} duplicates)
                        </div>
                        <div>
                          Settings included:{" "}
                          <strong>{restorePreview.hasSettings ? "Yes" : "No"}</strong>
                        </div>
                        <div>
                          Usage events: <strong>{restorePreview.usageEventCount}</strong>
                        </div>
                        <div>
                          Encrypted keys:{" "}
                          <strong>
                            {restorePreview.includesEncryptedCredentials ? "Included" : "Excluded"}
                          </strong>
                        </div>
                      </div>

                      {!restorePreview.includesEncryptedCredentials &&
                      restorePreview.connectionCount > 0 ? (
                        <p className="text-[11px] text-amber-500">
                          Note: API secrets were excluded from this backup. Connection metadata will
                          be restored and require reconnecting API keys.
                        </p>
                      ) : null}

                      <div className="flex flex-wrap gap-3 pt-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="restoreMode"
                            checked={restoreMode === "merge"}
                            onChange={() => {
                              setRestoreMode("merge");
                              setConfirmReplaceData(false);
                            }}
                          />
                          <span>Merge with existing data (skip duplicates)</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-rose-500">
                          <input
                            type="radio"
                            name="restoreMode"
                            checked={restoreMode === "replace"}
                            onChange={() => setRestoreMode("replace")}
                          />
                          <span>Replace all existing data</span>
                        </label>
                      </div>

                      {restorePreview.includesEncryptedCredentials ? (
                        <label className="block space-y-1 max-w-sm">
                          <span className="font-medium">Backup decryption password</span>
                          <input
                            type="password"
                            required
                            value={restorePassword}
                            onChange={(e) => setRestorePassword(e.target.value)}
                            placeholder="Enter backup password..."
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-2"
                          />
                        </label>
                      ) : null}

                      {confirmReplaceData ? (
                        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-500">
                          Warning: Replace mode will delete your current conversations, connections,
                          and usage history before importing. Click Confirm Replace below to
                          proceed.
                        </div>
                      ) : null}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRestorePreview(null);
                            setConfirmReplaceData(false);
                          }}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={restoreBusy}
                          className={`rounded-xl px-4 py-1.5 font-medium ${
                            confirmReplaceData
                              ? "bg-rose-600 text-white"
                              : "bg-emerald-500 text-slate-950"
                          }`}
                        >
                          {restoreBusy
                            ? "Restoring..."
                            : confirmReplaceData
                              ? "Confirm Replace"
                              : "Restore Backup"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p className="text-rose-500">{restorePreview.error}</p>
                  )
                ) : null}

                {restoreFeedback ? (
                  <p className="text-[11px] text-cyan-400">{restoreFeedback}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* APPLICATION & UPDATES */}
          {category === "application" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Application & Updates</h2>
                <p className="text-xs text-slate-500">
                  Windows release checks, integrity verification, diagnostics, and developer info.
                </p>
              </div>

              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">
                      {APP_CONFIG.name} v{APP_CONFIG.version}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Platform: {platform} · Repository: {APP_CONFIG.githubRepo}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={updateChecking}
                    onClick={() => void handleCheckUpdates()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 font-medium text-slate-950 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${updateChecking ? "animate-spin" : ""}`} />
                    {updateChecking ? "Checking..." : "Check for updates"}
                  </button>
                </div>

                {updateState ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-3 space-y-2">
                    <div className="flex items-center gap-2 font-medium">
                      {updateState.status === "up-to-date" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-cyan-400" />
                      )}
                      <span>{updateState.message}</span>
                    </div>

                    {updateState.releaseNotes ? (
                      <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap text-[11px] text-slate-500">
                        {updateState.releaseNotes}
                      </pre>
                    ) : null}

                    {(updateState.status === "available" ||
                      updateState.status === "update-available") &&
                    updateState.downloadUrl ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!downloadedVersion ? (
                          <button
                            type="button"
                            disabled={downloadingUpdate}
                            onClick={() => void handleDownloadUpdate()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-3.5 py-1.5 font-medium text-slate-950 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {downloadingUpdate
                              ? "Downloading & verifying SHA-512..."
                              : `Download v${updateState.latestVersion}`}
                          </button>
                        ) : askRestartInstall ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-emerald-500">
                              Verified update ready. Restart now to apply?
                            </span>
                            <button
                              type="button"
                              onClick={() => void store.installUpdate()}
                              className="rounded-lg bg-emerald-500 px-3 py-1 font-medium text-slate-950"
                            >
                              Restart & Open Folder
                            </button>
                            <button
                              type="button"
                              onClick={() => setAskRestartInstall(false)}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1"
                            >
                              Later
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {diagnostics ? (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 p-3 space-y-1 text-[11px] text-slate-500">
                    <div className="font-medium text-slate-700 dark:text-slate-300">
                      Diagnostics
                    </div>
                    <div>
                      App v{diagnostics.appVersion} · Electron {diagnostics.electronVersion} · Node{" "}
                      {diagnostics.nodeVersion} ({diagnostics.platform}
                      {diagnostics.arch ? `/${diagnostics.arch}` : ""})
                    </div>
                    {diagnostics.storageMode ? (
                      <div>
                        Storage mode:{" "}
                        {diagnostics.storageMode === "portable-local"
                          ? "Portable (next to executable)"
                          : diagnostics.storageMode === "portable-appdata-fallback"
                            ? "Portable (AppData fallback — folder read-only)"
                            : "Installed / AppData"}
                        {typeof diagnostics.globalShortcutRegistered === "boolean"
                          ? ` · Alt+Space hotkey: ${diagnostics.globalShortcutRegistered ? "Active" : "Unavailable"}`
                          : ""}
                      </div>
                    ) : null}
                    {diagnostics.storageWarning ? (
                      <div className="text-amber-500">{diagnostics.storageWarning}</div>
                    ) : null}
                    <div>Data folder: {diagnostics.dataDir}</div>
                    <div>Logs folder: {diagnostics.logsDir}</div>
                    {typeof diagnostics.sqliteSchemaVersion === "number" ? (
                      <div>
                        SQLite DB: {Math.round((diagnostics.sqliteDbSizeBytes ?? 0) / 1024)} KB ·
                        Schema v{diagnostics.sqliteSchemaVersion} · Integrity:{" "}
                        {diagnostics.sqliteIntegrityStatus ?? "unknown"} · Backups:{" "}
                        {diagnostics.sqliteBackupCount ?? 0}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => void store.openLogs()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Open logs
                  </button>

                  {confirmResetPrefs ? (
                    <div className="flex items-center gap-2">
                      <span className="text-amber-500">Reset UI/routing prefs only?</span>
                      <button
                        type="button"
                        onClick={() => {
                          store.resetPreferences();
                          setConfirmResetPrefs(false);
                        }}
                        className="rounded-lg bg-amber-500 px-3 py-1 font-medium text-slate-950"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetPrefs(false)}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetPrefs(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-slate-500 hover:text-amber-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset preferences
                    </button>
                  )}
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
