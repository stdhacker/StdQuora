import React, { useEffect, useMemo, useState } from "react";
import type { MemoryCategory, MemoryScope, MemoryStatus } from "@std-quora/shared";
import {
  Brain,
  Database,
  Download,
  Edit3,
  FolderKanban,
  History,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";
import { ProjectWorkspaceModal } from "./ProjectWorkspaceModal.tsx";
import { ToggleSwitch } from "./ToggleSwitch.tsx";

export function MemoryInspectorSection({ store }: { store: WorkspaceStore }): React.ReactElement {
  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | MemoryScope>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | MemoryStatus>("all");
  const [projModalOpen, setProjModalOpen] = useState(false);

  // Add manual memory state
  const [addOpen, setAddOpen] = useState(false);
  const [newScope, setNewScope] = useState<MemoryScope>("user");
  const [newProjectId, setNewProjectId] = useState<string>(
    () => store.memoryData.projects[0]?.id ?? "",
  );
  const [newCategory, setNewCategory] = useState<MemoryCategory>("preference");
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");

  // Edit & version history state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmClearAllMem, setConfirmClearAllMem] = useState(false);

  const [sqliteDiag, setSqliteDiag] = useState<{
    dbPath?: string;
    dbSizeBytes?: number;
    integrityStatus?: string;
    schemaVersion?: number;
    counts?: Record<string, number>;
    backupFiles?: string[];
  } | null>(null);

  const s = store.settings;

  useEffect(() => {
    void store.getSqliteDiagnostics().then((d) => {
      if (d) setSqliteDiag(d as typeof sqliteDiag);
    });
  }, [store]);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.memoryData.memories.filter((m) => {
      if (scopeFilter !== "all" && m.scope !== scopeFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q)
      );
    });
  }, [store.memoryData.memories, searchQuery, scopeFilter, statusFilter]);

  const handleAddMemory = (e: React.FormEvent): void => {
    e.preventDefault();
    const ok = store.addManualMemory({
      scope: newScope,
      projectId: newScope === "project" ? newProjectId || null : null,
      category: newCategory,
      title: newTitle || newCategory,
      content: newContent,
      confidence: newScope === "user" && newCategory === "preference" ? "preference" : "confirmed",
    });
    if (ok) {
      setNewTitle("");
      setNewContent("");
      setAddOpen(false);
    }
  };

  const handleExportMemory = async (): Promise<void> => {
    await store.saveExportedDocument({
      defaultFilename: `stdquora-memory-${new Date().toISOString().slice(0, 10)}.json`,
      format: "json",
      content: store.exportMemoryJson(),
    });
  };

  const handleImportMemoryFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const txt = await file.text();
      store.importMemoryJson(txt);
    } catch (err) {
      store.notify(err instanceof Error ? err.message : "Invalid memory JSON file.");
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Memory & Context Intelligence</h2>
          <p className="text-xs text-slate-500">
            Provider-independent memory stored locally in SQLite and shared safely across Gemini,
            Groq, OpenRouter, and all configured models.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setProjModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 font-medium hover:border-cyan-500/40 hover:text-cyan-400"
        >
          <FolderKanban className="h-3.5 w-3.5" />
          Manage Projects ({store.memoryData.projects.length})
        </button>
      </div>

      {/* Controls */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-3">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span>Enable provider-independent memory & context retrieval</span>
            <ToggleSwitch
              label="Enable provider-independent memory & context retrieval"
              checked={s.memoryEnabled !== false}
              onChange={(next) => store.updateSettings({ memoryEnabled: next })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Automatically detect important decisions, preferences & corrections</span>
            <ToggleSwitch
              label="Automatically detect important decisions, preferences & corrections"
              checked={s.autoMemoryExtraction !== false}
              onChange={(next) => store.updateSettings({ autoMemoryExtraction: next })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Enable isolated project-specific memory</span>
            <ToggleSwitch
              label="Enable isolated project-specific memory"
              checked={s.projectMemoryEnabled !== false}
              onChange={(next) => store.updateSettings({ projectMemoryEnabled: next })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Incremental conversation summarization for long threads</span>
            <ToggleSwitch
              label="Incremental conversation summarization for long threads"
              checked={s.autoSummarizationEnabled !== false}
              onChange={(next) => store.updateSettings({ autoSummarizationEnabled: next })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Show memory usage badge under assistant replies</span>
            <ToggleSwitch
              label="Show memory usage badge under assistant replies"
              checked={s.showMemoryUsageBadge !== false}
              onChange={(next) => store.updateSettings({ showMemoryUsageBadge: next })}
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 grid sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-medium">Context injection token budget</span>
            <input
              type="number"
              min={300}
              max={8000}
              step={100}
              value={s.memoryContextBudgetTokens ?? 1800}
              onChange={(e) =>
                store.updateSettings({
                  memoryContextBudgetTokens: Math.min(
                    8000,
                    Math.max(300, Number(e.target.value) || 1800),
                  ),
                })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-1.5"
            />
          </label>
        </div>
      </section>

      {/* Memory Inspector */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium text-sm">
            <Brain className="h-4 w-4 text-cyan-400" />
            <span>Memory Inspector ({filteredMemories.length})</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAddOpen(!addOpen)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-2.5 py-1 font-medium text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              Add memory
            </button>
            <button
              type="button"
              onClick={() => void handleExportMemory()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="h-3 w-3" />
              Export JSON
            </button>
            <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
              <Upload className="h-3 w-3" />
              <span>Import</span>
              <input
                type="file"
                accept=".json"
                onChange={(e) => void handleImportMemoryFile(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {addOpen ? (
          <form
            onSubmit={handleAddMemory}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-3 space-y-2.5"
          >
            <div className="grid sm:grid-cols-3 gap-2">
              <select
                value={newScope}
                onChange={(e) => setNewScope(e.target.value as MemoryScope)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5"
              >
                <option value="user">User Memory (Global)</option>
                <option value="project">Project Memory</option>
                <option value="conversation">Conversation Memory</option>
              </select>

              {newScope === "project" ? (
                <select
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5"
                >
                  <option value="">Select project...</option>
                  {store.memoryData.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : null}

              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5"
              >
                <option value="preference">Preference</option>
                <option value="requirement">Requirement</option>
                <option value="decision">Decision</option>
                <option value="architecture">Architecture</option>
                <option value="tech-stack">Tech Stack</option>
                <option value="bug">Bug</option>
                <option value="task">Task</option>
                <option value="fact">Fact</option>
              </select>
            </div>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Title (optional)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5"
            />
            <textarea
              required
              rows={2}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="What should STD QUORA remember? (API keys & passwords are blocked automatically)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-3 py-1 font-medium text-slate-950"
              >
                Save memory
              </button>
            </div>
          </form>
        ) : null}

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <label className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search memories..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] pl-8 pr-2.5 py-1.5"
            />
          </label>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as "all" | MemoryScope)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
          >
            <option value="all">All scopes</option>
            <option value="user">User</option>
            <option value="project">Project</option>
            <option value="conversation">Conversation</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | MemoryStatus)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="outdated">Outdated / Superseded</option>
          </select>
        </div>

        {/* Memory Cards */}
        {filteredMemories.length === 0 ? (
          <p className="py-6 text-center text-slate-400">
            No saved memories match the selected filter.
          </p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredMemories.map((m) => {
              const versions = store.memoryData.memoryVersions.filter((v) => v.memoryId === m.id);
              const projName = m.projectId
                ? store.memoryData.projects.find((p) => p.id === m.projectId)?.name
                : null;
              const isEditing = editingId === m.id;

              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    m.status === "outdated" || m.status === "disabled"
                      ? "border-slate-200/60 dark:border-slate-800/60 opacity-65"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-400 uppercase">
                        {m.scope}
                      </span>
                      <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        {m.category}
                      </span>
                      {projName ? (
                        <span className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">
                          {projName}
                        </span>
                      ) : null}
                      <span className="text-[10px] text-emerald-500">{m.confidence}</span>
                      {m.status !== "active" ? (
                        <span className="text-[10px] text-amber-500">({m.status})</span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                      {versions.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryId((cur) => (cur === m.id ? null : m.id))
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 px-1.5 py-0.5 text-[10px]"
                        >
                          <History className="h-3 w-3" />
                          History ({versions.length})
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setEditTitle(m.title);
                          setEditContent(m.content);
                        }}
                        className="rounded border border-slate-200 dark:border-slate-800 p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Edit memory"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => store.toggleMemoryStatus(m.id)}
                        className="rounded border border-slate-200 dark:border-slate-800 px-2 py-0.5 text-[10px]"
                      >
                        {m.status === "disabled" ? "Enable" : "Disable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => store.deleteMemoryRecord(m.id)}
                        className="rounded border border-rose-500/25 p-1 text-rose-500 hover:bg-rose-500/10"
                        aria-label="Delete memory"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1"
                      />
                      <textarea
                        rows={2}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            store.updateMemoryRecord(m.id, {
                              title: editTitle,
                              content: editContent,
                            });
                            setEditingId(null);
                          }}
                          className="rounded-lg bg-emerald-500 px-3 py-1 font-medium text-slate-950"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="font-medium text-slate-800 dark:text-slate-100">
                        {m.title}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{m.content}</p>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        Used {m.usageCount}× · {m.reason} · Updated{" "}
                        {new Date(m.updatedAt).toLocaleString()}
                      </div>
                    </>
                  )}

                  {expandedHistoryId === m.id && versions.length > 0 ? (
                    <div className="mt-2 rounded-lg bg-slate-50 dark:bg-[#0b0f17] p-2 space-y-1 text-[10px] text-slate-400">
                      {versions.map((v) => (
                        <div key={v.id}>
                          <strong>{new Date(v.createdAt).toLocaleString()}:</strong>{" "}
                          {v.changeReason} — &ldquo;{v.previousContent}&rdquo; → &ldquo;
                          {v.newContent}&rdquo;
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
          {confirmClearAllMem ? (
            <div className="flex items-center gap-2">
              <span className="text-rose-500">Clear all stored memories?</span>
              <button
                type="button"
                onClick={() => {
                  store.clearMemoriesByScope({ scope: "user" });
                  store.clearMemoriesByScope({ scope: "conversation" });
                  for (const p of store.memoryData.projects) {
                    store.clearMemoriesByScope({ projectId: p.id });
                  }
                  setConfirmClearAllMem(false);
                }}
                className="rounded-lg bg-rose-600 px-3 py-1 font-medium text-white"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAllMem(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-1"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAllMem(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 px-2.5 py-1 text-rose-500 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-3 w-3" />
              Clear saved memories
            </button>
          )}
        </div>
      </section>

      {/* SQLite Storage & Memory Diagnostics */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <Database className="h-4 w-4 text-emerald-500" />
            <span>SQLite Storage & Memory Diagnostics</span>
          </div>
          <button
            type="button"
            onClick={() => void store.createDatabaseSnapshot()}
            className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Create SQLite Snapshot
          </button>
        </div>

        {sqliteDiag ? (
          <div className="space-y-1 text-[11px] text-slate-500">
            <div>
              Database: <code>{sqliteDiag.dbPath}</code> (
              {Math.round((sqliteDiag.dbSizeBytes ?? 0) / 1024)} KB)
            </div>
            <div>
              Integrity: <span className="text-emerald-500">{sqliteDiag.integrityStatus}</span> ·
              Schema v{sqliteDiag.schemaVersion} · Auto-backups:{" "}
              {sqliteDiag.backupFiles?.length ?? 0}
            </div>
            {sqliteDiag.counts ? (
              <div>
                Tables: {sqliteDiag.counts.projects ?? 0} projects ·{" "}
                {sqliteDiag.counts.conversations ?? 0} chats · {sqliteDiag.counts.memories ?? 0}{" "}
                memories · {sqliteDiag.counts.summaries ?? 0} summaries ·{" "}
                {sqliteDiag.counts.fileReferences ?? 0} file refs ·{" "}
                {sqliteDiag.counts.retrievalLogs ?? 0} retrieval logs
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            Local storage diagnostics active ({store.memoryData.retrievalLogs.length} retrieval
            events recorded).
          </p>
        )}
      </section>

      <ProjectWorkspaceModal
        open={projModalOpen}
        onClose={() => setProjModalOpen(false)}
        store={store}
      />
    </div>
  );
}
