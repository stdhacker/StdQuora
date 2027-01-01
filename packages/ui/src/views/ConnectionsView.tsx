import React, { useMemo, useRef, useState } from "react";
import type { KeyImportPreviewResult } from "@std-quora/core";
import { evaluateConnectionPolicyNotice } from "@std-quora/providers";
import { computeConnectionUsageMap } from "@std-quora/quota";
import type { ConnectionStatus, ProviderConnection } from "@std-quora/shared";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  Info,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { MOCK_PROVIDERS } from "../mock/mockData.ts";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";
import { ToggleSwitch } from "../components/ToggleSwitch.tsx";

const PAGE_SIZE = 24;

export function getHealthBadgeMeta(status: ConnectionStatus): {
  label: string;
  className: string;
  dotClassName: string;
} {
  switch (status) {
    case "healthy":
      return {
        label: "Healthy",
        className: "bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-300",
        dotClassName: "bg-emerald-500",
      };
    case "invalid-key":
      return {
        label: "Invalid Key",
        className: "bg-rose-500/12 border-rose-500/30 text-rose-600 dark:text-rose-300",
        dotClassName: "bg-rose-500",
      };
    case "auth-failed":
      return {
        label: "Auth Failed",
        className: "bg-rose-500/12 border-rose-500/30 text-rose-600 dark:text-rose-300",
        dotClassName: "bg-rose-500",
      };
    case "rate-limited":
      return {
        label: "Rate Limited",
        className: "bg-amber-500/12 border-amber-500/30 text-amber-600 dark:text-amber-300",
        dotClassName: "bg-amber-500",
      };
    case "quota-exhausted":
      return {
        label: "Quota Exhausted",
        className: "bg-rose-500/12 border-rose-500/30 text-rose-600 dark:text-rose-300",
        dotClassName: "bg-rose-500",
      };
    case "temporarily-unavailable":
      return {
        label: "Unavailable",
        className: "bg-amber-500/12 border-amber-500/30 text-amber-600 dark:text-amber-300",
        dotClassName: "bg-amber-500",
      };
    case "network-error":
      return {
        label: "Network Error",
        className: "bg-orange-500/12 border-orange-500/30 text-orange-600 dark:text-orange-300",
        dotClassName: "bg-orange-500",
      };
    case "disabled":
      return {
        label: "Disabled",
        className: "bg-slate-500/12 border-slate-500/30 text-slate-500 dark:text-slate-400",
        dotClassName: "bg-slate-400",
      };
    default:
      return {
        label: "Unknown",
        className: "bg-slate-500/10 border-slate-400/25 text-slate-500 dark:text-slate-400",
        dotClassName: "bg-slate-400",
      };
  }
}

export function ConnectionsView({ store }: { store: WorkspaceStore }): React.ReactElement {
  const [searchQuery, setSearchQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ConnectionStatus>("all");
  const [collapsedProviders, setCollapsedProviders] = useState<Set<string>>(new Set());
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [detailConnId, setDetailConnId] = useState<string | null>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);

  // Add connection modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [providerId, setProviderId] = useState("google-gemini");
  const [label, setLabel] = useState("");
  const [accountIdentity, setAccountIdentity] = useState("");
  const [projectLabel, setProjectLabel] = useState("");
  const [projectId, setProjectId] = useState("");
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [markAsDefault, setMarkAsDefault] = useState(true);
  const [validating, setValidating] = useState(false);
  const [validationFeedback, setValidationFeedback] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  // Inline edit state
  const [editingConnId, setEditingConnId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editAccountIdentity, setEditAccountIdentity] = useState("");
  const [editProjectLabel, setEditProjectLabel] = useState("");
  const [editProjectId, setEditProjectId] = useState("");
  const [editBaseUrl, setEditBaseUrl] = useState("");

  // Import plain keys modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFilename, setImportFilename] = useState("keys.env");
  const [importRawText, setImportRawText] = useState("");
  const [importPreview, setImportPreview] = useState<KeyImportPreviewResult | null>(null);
  const [deleteFileReminder, setDeleteFileReminder] = useState<string | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  // Encrypted key export / restore modal state
  const [backupModalMode, setBackupModalMode] = useState<"export" | "restore" | null>(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupRestoreText, setBackupRestoreText] = useState("");
  const [backupError, setBackupError] = useState<string | null>(null);
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedProvider = MOCK_PROVIDERS.find((p) => p.id === providerId) ?? MOCK_PROVIDERS[0]!;
  const policyNotice = evaluateConnectionPolicyNotice(
    store.connections,
    providerId,
    projectLabel || accountIdentity,
  );
  const usageByConn = useMemo(
    () => computeConnectionUsageMap(store.connections, store.usageEvents),
    [store.connections, store.usageEvents],
  );

  // Check if there are potential duplicates or malformed imported entries
  const hasCleanupCandidates = useMemo(() => {
    const seenFingerprints = new Set<string>();
    for (const c of store.connections) {
      if (c.keyFingerprint) {
        if (seenFingerprints.has(c.keyFingerprint)) return true;
        seenFingerprints.add(c.keyFingerprint);
      }
      if (
        ["ivBase64", "saltBase64", "ciphertextBase64"].includes(c.label) ||
        c.accountIdentity === "ivBase64" ||
        c.lastResponseClassification === "missing-credential"
      ) {
        return true;
      }
    }
    return false;
  }, [store.connections]);

  const filteredConnections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.connections
      .filter((c) => {
        if (providerFilter !== "all" && c.providerId !== providerFilter) return false;
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
        if (!q) return true;
        return (
          c.label.toLowerCase().includes(q) ||
          (c.accountIdentity ?? "").toLowerCase().includes(q) ||
          (c.projectLabel ?? "").toLowerCase().includes(q) ||
          (c.projectId ?? "").toLowerCase().includes(q) ||
          c.providerId.toLowerCase().includes(q) ||
          c.maskedSuffix.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const provDiff = a.providerId.localeCompare(b.providerId);
        if (provDiff !== 0) return provDiff;
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return a.priority - b.priority;
      });
  }, [store.connections, searchQuery, providerFilter, statusFilter]);

  const visibleConnections = useMemo(
    () => filteredConnections.slice(0, visibleLimit),
    [filteredConnections, visibleLimit],
  );

  const groupedByProvider = useMemo(() => {
    const groups = new Map<string, ProviderConnection[]>();
    for (const c of visibleConnections) {
      const list = groups.get(c.providerId) ?? [];
      list.push(c);
      groups.set(c.providerId, list);
    }
    return [...groups.entries()];
  }, [visibleConnections]);

  const detailConn = useMemo(
    () => store.connections.find((c) => c.id === detailConnId) ?? null,
    [store.connections, detailConnId],
  );

  const openAddModalFor = (pid: string): void => {
    const meta = MOCK_PROVIDERS.find((p) => p.id === pid) ?? MOCK_PROVIDERS[0]!;
    setProviderId(pid);
    setLabel(`${meta.displayName} Connection`);
    setAccountIdentity("");
    setProjectLabel("");
    setProjectId("");
    setCustomBaseUrl(meta.supportsCustomBaseUrl ? meta.defaultBaseUrl : "");
    setApiKeyInput("");
    setValidationFeedback(null);
    setMarkAsDefault(!store.connections.some((c) => c.providerId === pid && c.isDefault));
    setAddModalOpen(true);
  };

  const handleValidate = async (): Promise<void> => {
    if (selectedProvider.requiresKey && !apiKeyInput.trim()) return;
    setValidating(true);
    setValidationFeedback(null);
    const res = await store.validateKey(providerId, apiKeyInput, customBaseUrl);
    setValidationFeedback({
      valid: res.valid,
      message: res.message ?? (res.valid ? "Verified." : "Validation failed."),
    });
    setValidating(false);
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (selectedProvider.requiresKey && !apiKeyInput.trim()) return;
    await store.addConnection(
      providerId,
      label || `${selectedProvider.displayName} Connection`,
      apiKeyInput,
      Boolean(validationFeedback?.valid),
      projectLabel,
      selectedProvider.supportsCustomBaseUrl ? customBaseUrl : undefined,
      markAsDefault,
      accountIdentity,
      projectId,
    );
    setApiKeyInput("");
    setAccountIdentity("");
    setProjectLabel("");
    setProjectId("");
    setCustomBaseUrl("");
    setValidationFeedback(null);
    setAddModalOpen(false);
  };

  const handleImportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setImportFilename(file.name);
    setImportRawText(text);
    const preview = await store.previewKeyImport(text, file.name);
    setImportPreview(preview);
  };

  const handlePreviewPaste = async (): Promise<void> => {
    if (!importRawText.trim()) return;
    const preview = await store.previewKeyImport(importRawText, importFilename);
    setImportPreview(preview);
  };

  const handleConfirmImport = async (): Promise<void> => {
    if (!importPreview) return;
    const res = await store.commitKeyImport(importPreview.items);
    const fileLabel = importFilename;
    setImportPreview(null);
    setImportRawText("");
    setImportModalOpen(false);
    if (res.imported > 0) {
      setDeleteFileReminder(
        `Imported ${res.imported} connection(s) (skipped ${res.skippedDuplicates} duplicate(s)). Delete "${fileLabel}" so plain-text keys are not left on disk.`,
      );
    }
  };

  const handleExportEncrypted = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBackupError(null);
    try {
      const payload = await store.exportEncryptedBackup(backupPassword);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stdquora-keys-${new Date().toISOString().slice(0, 10)}.stdq.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupPassword("");
      setBackupModalMode(null);
      store.notify("Exported encrypted key backup");
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Failed to export backup");
    }
  };

  const handleRestoreEncrypted = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBackupError(null);
    try {
      const res = await store.importEncryptedBackup(
        backupRestoreText.trim() ? backupRestoreText : null,
        backupPassword,
      );
      setBackupPassword("");
      setBackupRestoreText("");
      setBackupModalMode(null);
      store.notify(
        `Restored ${res.imported} key(s) (skipped ${res.skippedDuplicates} duplicate(s)).`,
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Failed to decrypt backup");
    }
  };

  const toggleGroupCollapse = (pid: string): void => {
    setCollapsedProviders((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">API Keys & Connections</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Vault: <code className="text-[11px]">{store.vaultKind}</code> · Independent accounts
              and projects remain separate without rotating credentials to bypass limits.
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
            {hasCleanupCandidates ? (
              <button
                type="button"
                onClick={() => void store.cleanDuplicateAndCorruptConnections()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-300 hover:bg-amber-500/15 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Clean duplicates/invalid
              </button>
            ) : null}
            <button
              type="button"
              disabled={store.healthRefreshing || store.connections.length === 0}
              onClick={() => void store.refreshConnectionsHealth()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 disabled:opacity-45 transition-colors"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${store.healthRefreshing ? "animate-spin" : ""}`}
              />
              {store.healthRefreshing ? "Checking..." : "Refresh Health"}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setActionsMenuOpen((prev) => !prev)}
                aria-expanded={actionsMenuOpen}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import / Backup</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {actionsMenuOpen ? (
                <div
                  onMouseLeave={() => setActionsMenuOpen(false)}
                  className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1 shadow-xl text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      setImportPreview(null);
                      setImportModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5 text-slate-400" />
                    Import key file...
                  </button>
                  <button
                    type="button"
                    disabled={store.connections.length === 0}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      setBackupError(null);
                      setBackupPassword("");
                      setBackupModalMode("export");
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                    Encrypted export...
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      setBackupError(null);
                      setBackupPassword("");
                      setBackupRestoreText("");
                      setBackupModalMode("restore");
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                    Restore backup...
                  </button>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => openAddModalFor("google-gemini")}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-medium text-slate-950 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add connection
            </button>
          </div>
        </div>

        {deleteFileReminder ? (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{deleteFileReminder}</span>
            </div>
            <button
              type="button"
              onClick={() => setDeleteFileReminder(null)}
              className="rounded-lg border border-amber-500/30 px-2.5 py-1 text-[11px]"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Search & Filters */}
        {store.connections.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleLimit(PAGE_SIZE);
                }}
                placeholder="Search by account, project ID, label, or key suffix..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
              />
            </label>
            <select
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              aria-label="Filter by provider"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 text-xs"
            >
              <option value="all">All providers ({store.connections.length})</option>
              {MOCK_PROVIDERS.map((p) => {
                const cnt = store.connections.filter((c) => c.providerId === p.id).length;
                if (cnt === 0) return null;
                return (
                  <option key={p.id} value={p.id}>
                    {p.displayName} ({cnt})
                  </option>
                );
              })}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | ConnectionStatus);
                setVisibleLimit(PAGE_SIZE);
              }}
              aria-label="Filter by health status"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 text-xs"
            >
              <option value="all">All statuses</option>
              <option value="healthy">Healthy</option>
              <option value="invalid-key">Invalid Key</option>
              <option value="auth-failed">Auth Failed</option>
              <option value="rate-limited">Rate Limited</option>
              <option value="quota-exhausted">Quota Exhausted</option>
              <option value="temporarily-unavailable">Temporarily Unavailable</option>
              <option value="network-error">Network Error</option>
              <option value="disabled">Disabled</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>
        ) : null}

        {/* Saved Connections Grouped by Provider */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Connections ({filteredConnections.length}
              {filteredConnections.length !== store.connections.length
                ? ` of ${store.connections.length}`
                : ""}
              )
            </h3>
          </div>

          {store.connections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-[#101622]/60 p-8 text-center space-y-3">
              <KeyRound className="h-6 w-6 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No connections configured. Add a connection, import `.env`/`.json`/`.txt`, or
                restore a backup.
              </p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openAddModalFor("google-gemini")}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-medium text-slate-950"
                >
                  Add connection
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBackupError(null);
                    setBackupPassword("");
                    setBackupRestoreText("");
                    setBackupModalMode("restore");
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Restore backup
                </button>
              </div>
            </div>
          ) : groupedByProvider.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-6 text-center text-xs text-slate-500">
              No connections match your current search or filter.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedByProvider.map(([pid, groupConns]) => {
                const providerMeta = MOCK_PROVIDERS.find((p) => p.id === pid);
                const collapsed = collapsedProviders.has(pid);
                const totalForProvider = store.connections.filter(
                  (c) => c.providerId === pid,
                ).length;

                return (
                  <div
                    key={pid}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroupCollapse(pid)}
                      className="w-full flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-[#0d121d] text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        {collapsed ? (
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        )}
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                          {providerMeta?.displayName ?? pid} — {totalForProvider} connection
                          {totalForProvider === 1 ? "" : "s"}
                        </span>
                        {providerMeta ? (
                          <span className="rounded bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 capitalize">
                            Scope: {providerMeta.quotaScope}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {groupConns.filter((c) => c.status === "healthy").length} healthy
                      </span>
                    </button>

                    {!collapsed ? (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {groupConns.map((conn) => {
                          const usage = usageByConn[conn.id];
                          const isEditing = editingConnId === conn.id;
                          const badge = getHealthBadgeMeta(conn.status);

                          return (
                            <div key={conn.id} className="p-3.5 space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`h-2 w-2 rounded-full shrink-0 ${badge.dotClassName}`}
                                      title={badge.label}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setDetailConnId(conn.id)}
                                      className="text-sm font-medium text-left hover:text-cyan-400 transition-colors truncate"
                                    >
                                      {conn.label}
                                    </button>
                                    {conn.isDefault ? (
                                      <span
                                        title="Default connection"
                                        className="inline-flex shrink-0"
                                      >
                                        <Star className="h-3 w-3 text-emerald-500 fill-current" />
                                      </span>
                                    ) : null}
                                    <span className="text-[11px] font-medium text-slate-500">
                                      {badge.label}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                                    {conn.accountIdentity ? (
                                      <span className="text-slate-700 dark:text-slate-300">
                                        {conn.accountIdentity}
                                      </span>
                                    ) : null}
                                    {conn.projectLabel || conn.projectId ? (
                                      <span>
                                        {conn.accountIdentity ? "· " : ""}
                                        {[conn.projectLabel, conn.projectId]
                                          .filter(Boolean)
                                          .join(" / ")}
                                      </span>
                                    ) : null}
                                    <code className="font-mono text-slate-400">
                                      {conn.maskedSuffix}
                                    </code>
                                    <span>
                                      · Priority #{conn.priority + 1} ·{" "}
                                      {usage?.observedRequests ?? 0} req (
                                      {usage?.failedRequests ?? 0} err) ·{" "}
                                      {(usage?.observedTotalTokens ?? 0).toLocaleString()} tok
                                    </span>
                                    {conn.lastHealthCheckAt ? (
                                      <span>
                                        · Checked{" "}
                                        {new Date(conn.lastHealthCheckAt).toLocaleDateString()}
                                      </span>
                                    ) : null}
                                  </div>
                                  {conn.lastErrorCategory ? (
                                    <p className="text-[11px] text-amber-500 truncate max-w-2xl">
                                      {conn.lastErrorCategory}
                                    </p>
                                  ) : null}
                                </div>

                                <div className="flex flex-wrap items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setDetailConnId(conn.id)}
                                    title="Connection details & supported models"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-500 hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    aria-label="Details"
                                  >
                                    <Info className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => store.moveConnectionPriority(conn.id, "up")}
                                    title="Increase priority"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    aria-label="Move priority up"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => store.moveConnectionPriority(conn.id, "down")}
                                    title="Decrease priority"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    aria-label="Move priority down"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  {!conn.isDefault ? (
                                    <button
                                      type="button"
                                      onClick={() => store.setDefaultConnection(conn.id)}
                                      className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] hover:border-emerald-500/40 hover:text-emerald-400"
                                    >
                                      Set default
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => void store.testConnection(conn.id)}
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    Test
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingConnId(conn.id);
                                      setEditLabel(conn.label);
                                      setEditAccountIdentity(conn.accountIdentity ?? "");
                                      setEditProjectLabel(conn.projectLabel ?? "");
                                      setEditProjectId(conn.projectId ?? "");
                                      setEditBaseUrl(conn.customBaseUrl ?? "");
                                    }}
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    aria-label="Edit connection"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => store.toggleConnection(conn.id)}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                                      conn.enabled
                                        ? "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                                        : "border-amber-500/30 text-amber-500"
                                    }`}
                                  >
                                    {conn.enabled ? "Enabled" : "Disabled"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void store.deleteConnection(conn.id)}
                                    className="rounded-lg border border-rose-500/25 p-1.5 text-rose-500 hover:bg-rose-500/10"
                                    aria-label="Delete connection"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isEditing ? (
                                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
                                  <input
                                    type="text"
                                    value={editLabel}
                                    onChange={(e) => setEditLabel(e.target.value)}
                                    placeholder="Connection label"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={editAccountIdentity}
                                    onChange={(e) => setEditAccountIdentity(e.target.value)}
                                    placeholder="Account identity (e.g. Google Account 01)"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={editProjectLabel}
                                    onChange={(e) => setEditProjectLabel(e.target.value)}
                                    placeholder="Project name"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={editProjectId}
                                    onChange={(e) => setEditProjectId(e.target.value)}
                                    placeholder="Project ID (optional)"
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 text-xs"
                                  />
                                  <div className="flex gap-2">
                                    {providerMeta?.supportsCustomBaseUrl ? (
                                      <input
                                        type="url"
                                        value={editBaseUrl}
                                        onChange={(e) => setEditBaseUrl(e.target.value)}
                                        placeholder="Base URL"
                                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 text-xs"
                                      />
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        store.updateConnectionDetails(conn.id, {
                                          label: editLabel,
                                          accountIdentity: editAccountIdentity,
                                          projectLabel: editProjectLabel,
                                          projectId: editProjectId,
                                          customBaseUrl: providerMeta?.supportsCustomBaseUrl
                                            ? editBaseUrl
                                            : undefined,
                                        });
                                        setEditingConnId(null);
                                      }}
                                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-slate-950"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingConnId(null)}
                                      className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {filteredConnections.length > visibleLimit ? (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-4 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Show more ({filteredConnections.length - visibleLimit} remaining)
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </section>

        {/* Providers & Official Account Limits */}
        <section className="space-y-3">
          <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Providers ({MOCK_PROVIDERS.length})
          </h3>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {MOCK_PROVIDERS.map((prov) => {
              const savedCount = store.connections.filter((c) => c.providerId === prov.id).length;
              const provModels = store.models.filter((m) => m.providerId === prov.id);
              return (
                <div
                  key={prov.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-medium">{prov.displayName}</h4>
                        <div className="flex flex-wrap gap-1.5 mt-0.5">
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-300 capitalize">
                            Scope: {prov.quotaScope}
                          </span>
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-300">
                            {provModels.length} models
                          </span>
                        </div>
                      </div>
                      <a
                        href={prov.apiKeyDocsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-500 hover:underline shrink-0"
                      >
                        Docs <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {prov.freeModelsSummary}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {prov.accountLimitSummary}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {savedCount} saved
                    </span>
                    <div className="flex items-center gap-1.5">
                      {savedCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => void store.refreshModelsForProvider(prov.id)}
                          title="Refresh models"
                          className="rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openAddModalFor(prov.id)}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] font-medium hover:border-emerald-500/40 hover:text-emerald-400 transition-colors"
                      >
                        + Add connection
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Connection Details Modal / Drawer */}
      {detailConn ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">{detailConn.label}</h3>
                <p className="text-[11px] text-slate-500">
                  {MOCK_PROVIDERS.find((p) => p.id === detailConn.providerId)?.displayName ??
                    detailConn.providerId}{" "}
                  · <code>{detailConn.maskedSuffix}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailConnId(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Account Identity</div>
                  <div className="font-medium mt-0.5 truncate">
                    {detailConn.accountIdentity || "Unassigned"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Project</div>
                  <div className="font-medium mt-0.5 truncate">
                    {[detailConn.projectLabel, detailConn.projectId].filter(Boolean).join(" · ") ||
                      "Default / N/A"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Health Status</div>
                  <div className="font-medium mt-0.5 flex items-center gap-1">
                    <Activity className="h-3 w-3 text-cyan-400" />
                    {getHealthBadgeMeta(detailConn.status).label}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Last Success</div>
                  <div className="mt-0.5 tabular-nums">
                    {detailConn.lastSuccessfulRequestAt
                      ? new Date(detailConn.lastSuccessfulRequestAt).toLocaleString()
                      : "None yet"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Last Failed</div>
                  <div className="mt-0.5 tabular-nums">
                    {detailConn.lastFailedRequestAt
                      ? new Date(detailConn.lastFailedRequestAt).toLocaleString()
                      : "None"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Created</div>
                  <div className="mt-0.5 tabular-nums">
                    {detailConn.createdAt
                      ? new Date(detailConn.createdAt).toLocaleDateString()
                      : "N/A"}
                  </div>
                </div>
              </div>

              {detailConn.lastErrorCategory ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300 space-y-1">
                  <div className="font-medium">
                    Last Error ({detailConn.lastResponseClassification ?? detailConn.status})
                  </div>
                  <div className="text-[11px]">{detailConn.lastErrorCategory}</div>
                  <div className="text-[11px] text-amber-600/90 dark:text-amber-200/80 pt-0.5">
                    Suggested fix:{" "}
                    {detailConn.status === "invalid-key" || detailConn.status === "auth-failed"
                      ? "Verify or rotate this API credential in the provider dashboard, then click Test Connection."
                      : detailConn.status === "rate-limited"
                        ? "Temporary rate limit hit; Smart routing enforces a short cooldown automatically."
                        : detailConn.status === "quota-exhausted"
                          ? "Quota exhausted on this account/project; wait for reset or check billing."
                          : detailConn.status === "network-error"
                            ? "Check internet access, proxy/firewall, or custom Base URL settings."
                            : "Click Test Connection to run a live health check."}
                  </div>
                </div>
              ) : null}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium text-slate-700 dark:text-slate-200">
                    Associated Models (
                    {store.models.filter((m) => m.providerId === detailConn.providerId).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => void store.refreshModelsForProvider(detailConn.providerId)}
                    className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh catalogue
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {store.models
                    .filter((m) => m.providerId === detailConn.providerId)
                    .map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg border border-slate-200/70 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{m.displayName}</div>
                          <div className="text-[10px] text-slate-400 font-mono truncate">
                            {m.id}
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {m.contextWindow ? `${Math.round(m.contextWindow / 1000)}k ctx` : "ctx"}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => void store.testConnection(detailConn.id)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Test Connection
              </button>
              <button
                type="button"
                onClick={() => setDetailConnId(null)}
                className="rounded-xl bg-emerald-500 px-3.5 py-1.5 font-medium text-slate-950"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Add Connection Modal */}
      {addModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Add API Connection</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-xs text-slate-500"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium">Provider</span>
                <select
                  value={providerId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const meta = MOCK_PROVIDERS.find((p) => p.id === pid);
                    setProviderId(pid);
                    setLabel(`${meta?.displayName ?? pid} Connection`);
                    setCustomBaseUrl(meta?.supportsCustomBaseUrl ? meta.defaultBaseUrl : "");
                    setValidationFeedback(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                >
                  {MOCK_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-medium">Account Identity</span>
                  <input
                    type="text"
                    value={accountIdentity}
                    onChange={(e) => setAccountIdentity(e.target.value)}
                    placeholder="e.g. Google Account 01"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Connection Label</span>
                  <input
                    type="text"
                    required
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-medium">Project Name (optional)</span>
                  <input
                    type="text"
                    value={projectLabel}
                    onChange={(e) => setProjectLabel(e.target.value)}
                    placeholder="e.g. Project 01"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Project ID (optional)</span>
                  <input
                    type="text"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    placeholder="gen-lang-client-..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 font-mono"
                  />
                </label>
              </div>

              {selectedProvider.supportsCustomBaseUrl ? (
                <label className="block space-y-1">
                  <span className="font-medium">Base URL</span>
                  <input
                    type="url"
                    value={customBaseUrl}
                    onChange={(e) => setCustomBaseUrl(e.target.value)}
                    placeholder={selectedProvider.defaultBaseUrl}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 font-mono"
                  />
                </label>
              ) : null}

              <label className="block space-y-1">
                <span className="font-medium">
                  API Key {selectedProvider.requiresKey ? "" : "(optional)"}
                </span>
                <input
                  type="password"
                  required={selectedProvider.requiresKey}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={selectedProvider.requiresKey ? "Paste key..." : "Optional token"}
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 font-mono"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <span>Use as default connection for {selectedProvider.displayName}</span>
                <ToggleSwitch
                  label="Use as default connection"
                  checked={markAsDefault}
                  onChange={setMarkAsDefault}
                />
              </div>

              {policyNotice ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                  {policyNotice}
                </div>
              ) : null}

              {validationFeedback ? (
                <div
                  className={`rounded-xl border p-2.5 text-[11px] flex items-center gap-2 ${
                    validationFeedback.valid
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{validationFeedback.message}</span>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={validating || (selectedProvider.requiresKey && !apiKeyInput.trim())}
                onClick={() => void handleValidate()}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {validating ? "Testing..." : "Test"}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-medium text-slate-950"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Save connection
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Import Keys Modal */}
      {importModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Import Plain Keys (.json / .env / .txt)</h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="text-xs text-slate-500"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={importFileInputRef}
                type="file"
                accept=".json,.env,.txt"
                onChange={(e) => void handleImportFileSelect(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-medium text-slate-950"
              >
                <Upload className="h-3.5 w-3.5" />
                Select file
              </button>
            </div>

            <textarea
              value={importRawText}
              onChange={(e) => setImportRawText(e.target.value)}
              rows={4}
              placeholder="GEMINI_API_KEY=..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-3 text-xs font-mono"
            />

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!importRawText.trim()}
                onClick={() => void handlePreviewPaste()}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Preview
              </button>
            </div>

            {importPreview ? (
              <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                {importPreview.encryptedBackupDetected ? (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300 space-y-1.5">
                    <div className="font-medium">Encrypted backup detected</div>
                    <p className="text-[11px]">
                      This file is encrypted (`{importFilename}`). Use Restore Backup with your
                      password instead of plain-text import.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="text-[11px] text-slate-500">
                      Found {importPreview.items.length} · New:{" "}
                      {importPreview.items.length - importPreview.skippedDuplicates} · Duplicates
                      skipped: {importPreview.skippedDuplicates}
                    </div>
                    {importPreview.items.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-2 border ${
                          item.isDuplicate
                            ? "border-slate-200 dark:border-slate-800 opacity-50"
                            : "border-emerald-500/25 bg-emerald-500/5"
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-medium">{item.providerId}</span> ·{" "}
                          <span className="truncate">{item.label}</span>
                          <code className="ml-2 text-slate-400">{item.maskedSuffix}</code>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {item.isDuplicate ? "Duplicate" : "Ready"}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !importPreview ||
                  importPreview.encryptedBackupDetected ||
                  importPreview.items.length - importPreview.skippedDuplicates <= 0
                }
                onClick={() => void handleConfirmImport()}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-medium text-slate-950 disabled:opacity-50"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Encrypted Export / Restore Backup Modal */}
      {backupModalMode ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) =>
              void (backupModalMode === "export"
                ? handleExportEncrypted(e)
                : handleRestoreEncrypted(e))
            }
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {backupModalMode === "export" ? "Encrypted Export" : "Restore Backup"}
              </h3>
              <button
                type="button"
                onClick={() => setBackupModalMode(null)}
                className="text-slate-500"
              >
                Close
              </button>
            </div>

            {backupModalMode === "restore" ? (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {store.hasEmbeddedVault
                    ? "Leave the file blank and enter your password to unlock the built-in encrypted key vault, or select another .stdq.json file."
                    : "Select a .stdq.json file below, or enter your password when using a build with an embedded encrypted vault."}
                </p>
                <input
                  ref={restoreFileInputRef}
                  type="file"
                  accept=".json,.stdq.json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setBackupRestoreText(await file.text());
                  }}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => restoreFileInputRef.current?.click()}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Choose .stdq.json file (optional)
                  </button>
                  {backupRestoreText.trim() ? (
                    <span className="text-[11px] text-emerald-500">Custom file loaded</span>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Encrypted locally with PBKDF2-SHA256 + AES-256-GCM.
              </p>
            )}

            <label className="block space-y-1">
              <span className="font-medium">Password (min 6 characters)</span>
              <input
                type="password"
                required
                minLength={6}
                autoFocus
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="Enter password..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
              />
            </label>

            {backupError ? (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-500">
                {backupError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBackupModalMode(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-medium text-slate-950"
              >
                {backupModalMode === "export" ? "Download" : "Decrypt & Restore"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
