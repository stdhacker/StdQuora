import React, { useMemo, useState } from "react";
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  buildProjectHealthSnapshot,
  buildProjectKnowledgeGraph,
  extractTextLocallyFromBytes,
  formatBytes,
  validateDocumentFile,
} from "@std-quora/core";
import type { ProjectTimelineEventType } from "@std-quora/shared";
import {
  Activity,
  Clock,
  FileText,
  FolderKanban,
  GitBranch,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";

export function ProjectWorkspaceModal({
  open,
  onClose,
  store,
}: {
  open: boolean;
  onClose: () => void;
  store: WorkspaceStore;
}): React.ReactElement | null {
  const [selectedProjId, setSelectedProjId] = useState<string>(
    () => store.activeConversation?.projectId ?? store.memoryData.projects[0]?.id ?? "",
  );
  const [tab, setTab] = useState<"overview" | "files" | "timeline" | "graph">("overview");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Create new project state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newGoals, setNewGoals] = useState("");
  const [newStack, setNewStack] = useState("");

  // Timeline event add state
  const [tlType, setTlType] = useState<ProjectTimelineEventType>("decision-made");
  const [tlTitle, setTlTitle] = useState("");
  const [tlDetail, setTlDetail] = useState("");

  // Project inline quick-add tags
  const [techInput, setTechInput] = useState("");
  const [bugInput, setBugInput] = useState("");
  const [taskInput, setTaskInput] = useState("");

  const activeProj = useMemo(
    () =>
      store.memoryData.projects.find((p) => p.id === selectedProjId) ??
      store.memoryData.projects[0] ??
      null,
    [store.memoryData.projects, selectedProjId],
  );

  const snapshot = useMemo(() => {
    if (!activeProj) return null;
    return buildProjectHealthSnapshot(
      activeProj,
      store.memoryData.memories,
      store.memoryData.fileReferences,
      store.memoryData.timelineEvents,
    );
  }, [
    activeProj,
    store.memoryData.memories,
    store.memoryData.fileReferences,
    store.memoryData.timelineEvents,
  ]);

  const graph = useMemo(() => {
    if (!activeProj) return null;
    return buildProjectKnowledgeGraph(
      activeProj,
      store.memoryData.memories,
      store.memoryData.fileReferences,
      store.conversations,
    );
  }, [activeProj, store.memoryData.memories, store.memoryData.fileReferences, store.conversations]);

  if (!open) return null;

  const handleCreateProject = (e: React.FormEvent): void => {
    e.preventDefault();
    const created = store.createProject({
      name: newName,
      description: newDesc,
      goals: newGoals,
      techStack: newStack
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    if (created) {
      setSelectedProjId(created.id);
      if (store.activeConversation) {
        store.setConversationProject(store.activeConversation.id, created.id);
      }
      setCreating(false);
      setNewName("");
      setNewDesc("");
      setNewGoals("");
      setNewStack("");
    }
  };

  const handleAddTimeline = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!activeProj || !tlTitle.trim()) return;
    store.addProjectTimelineEvent(activeProj.id, {
      eventType: tlType,
      title: tlTitle,
      detail: tlDetail,
    });
    setTlTitle("");
    setTlDetail("");
  };

  const projTimeline = activeProj
    ? store.memoryData.timelineEvents.filter((t) => t.projectId === activeProj.id)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl h-[82vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] shadow-2xl flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold">Project Workspaces & Context</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreating(!creating)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-medium text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              New project
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Project List Sidebar */}
          <aside className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/70 dark:border-slate-800/70 p-3 space-y-1.5 overflow-y-auto bg-slate-50/50 dark:bg-[#0d121d]">
            {store.memoryData.projects.length === 0 ? (
              <p className="text-[11px] text-slate-400 p-2">No projects created yet.</p>
            ) : (
              store.memoryData.projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProjId(p.id)}
                  className={`w-full text-left rounded-xl px-3 py-2 transition-colors ${
                    activeProj?.id === p.id
                      ? "bg-slate-200/80 dark:bg-slate-800 text-slate-950 dark:text-slate-50 font-medium"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="truncate">{p.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{p.currentPhase}</div>
                </button>
              ))
            )}
          </aside>

          {/* Right Panel */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
            {creating ? (
              <form
                onSubmit={handleCreateProject}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/60 dark:bg-[#0b0f17]"
              >
                <div className="text-sm font-medium">Create project workspace</div>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Project name (e.g. STD QUORA)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5"
                />
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Short description"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5"
                />
                <input
                  type="text"
                  value={newGoals}
                  onChange={(e) => setNewGoals(e.target.value)}
                  placeholder="Primary project goals"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5"
                />
                <input
                  type="text"
                  value={newStack}
                  onChange={(e) => setNewStack(e.target.value)}
                  placeholder="Tech stack (comma-separated: Electron, React, TypeScript, SQLite)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-500 px-4 py-1.5 font-medium text-slate-950"
                  >
                    Create
                  </button>
                </div>
              </form>
            ) : null}

            {activeProj && snapshot ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold">{activeProj.name}</h4>
                    <p className="text-[11px] text-slate-500">
                      {activeProj.description || "No description"} · Phase:{" "}
                      {activeProj.currentPhase}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {store.activeConversation ? (
                      <button
                        type="button"
                        onClick={() => {
                          const linked = store.activeConversation?.projectId === activeProj.id;
                          store.setConversationProject(
                            store.activeConversation!.id,
                            linked ? null : activeProj.id,
                          );
                          store.notify(
                            linked
                              ? "Detached chat from project"
                              : `Linked chat to ${activeProj.name}`,
                          );
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                          store.activeConversation.projectId === activeProj.id
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500 font-medium"
                            : "border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        {store.activeConversation.projectId === activeProj.id
                          ? "Linked to active chat"
                          : "Link to active chat"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => store.deleteProject(activeProj.id)}
                      className="rounded-lg border border-rose-500/25 p-1.5 text-rose-500 hover:bg-rose-500/10"
                      aria-label="Delete project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="flex gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
                  <button
                    type="button"
                    onClick={() => setTab("overview")}
                    className={`rounded-lg px-3 py-1 font-medium ${
                      tab === "overview"
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                        : "text-slate-500"
                    }`}
                  >
                    <Activity className="inline h-3 w-3 mr-1" />
                    Health Snapshot
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("files")}
                    className={`rounded-lg px-3 py-1 font-medium ${
                      tab === "files"
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                        : "text-slate-500"
                    }`}
                  >
                    <FileText className="inline h-3 w-3 mr-1" />
                    Files (
                    {
                      store.memoryData.fileReferences.filter((f) => f.projectId === activeProj.id)
                        .length
                    }
                    )
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("timeline")}
                    className={`rounded-lg px-3 py-1 font-medium ${
                      tab === "timeline"
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                        : "text-slate-500"
                    }`}
                  >
                    <Clock className="inline h-3 w-3 mr-1" />
                    Timeline ({projTimeline.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("graph")}
                    className={`rounded-lg px-3 py-1 font-medium ${
                      tab === "graph"
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                        : "text-slate-500"
                    }`}
                  >
                    <GitBranch className="inline h-3 w-3 mr-1" />
                    Knowledge Graph
                  </button>
                </div>

                {tab === "overview" ? (
                  <div className="space-y-4">
                    {/* Snapshot Cards */}
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Memories</div>
                        <div className="text-sm font-semibold tabular-nums">
                          {snapshot.memoriesCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Completed</div>
                        <div className="text-sm font-semibold text-emerald-500 tabular-nums">
                          {snapshot.completedCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Pending</div>
                        <div className="text-sm font-semibold text-cyan-400 tabular-nums">
                          {snapshot.pendingCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Bugs</div>
                        <div className="text-sm font-semibold text-rose-500 tabular-nums">
                          {snapshot.knownBugsCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Decisions</div>
                        <div className="text-sm font-semibold tabular-nums">
                          {snapshot.decisionsCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <div className="text-[10px] text-slate-400">Files</div>
                        <div className="text-sm font-semibold tabular-nums">
                          {snapshot.filesCount}
                        </div>
                      </div>
                    </div>

                    {/* Editable Tech Stack, Pending Tasks & Bugs */}
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="font-medium">Tech Stack</div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeProj.techStack.map((t, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded-md bg-cyan-500/10 border border-cyan-500/25 px-2 py-0.5 text-[11px] text-cyan-400"
                            >
                              {t}
                              <button
                                type="button"
                                onClick={() =>
                                  store.updateProject(activeProj.id, {
                                    techStack: activeProj.techStack.filter((_, idx) => idx !== i),
                                  })
                                }
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!techInput.trim()) return;
                              store.updateProject(activeProj.id, {
                                techStack: [...activeProj.techStack, techInput.trim()],
                              });
                              setTechInput("");
                            }}
                            className="inline-flex gap-1"
                          >
                            <input
                              type="text"
                              value={techInput}
                              onChange={(e) => setTechInput(e.target.value)}
                              placeholder="+ Add tech"
                              className="w-28 rounded-md border border-slate-200 dark:border-slate-800 bg-transparent px-2 py-0.5 text-[11px]"
                            />
                          </form>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
                          <div className="font-medium">Pending Tasks</div>
                          <ul className="space-y-1 text-[11px]">
                            {activeProj.pendingTasks.map((t, i) => (
                              <li key={i} className="flex justify-between gap-2">
                                <span>• {t}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    store.updateProject(activeProj.id, {
                                      pendingTasks: activeProj.pendingTasks.filter(
                                        (_, idx) => idx !== i,
                                      ),
                                      completedFeatures: [...activeProj.completedFeatures, t],
                                    })
                                  }
                                  className="text-emerald-500"
                                >
                                  Done
                                </button>
                              </li>
                            ))}
                          </ul>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!taskInput.trim()) return;
                              store.updateProject(activeProj.id, {
                                pendingTasks: [...activeProj.pendingTasks, taskInput.trim()],
                              });
                              setTaskInput("");
                            }}
                          >
                            <input
                              type="text"
                              value={taskInput}
                              onChange={(e) => setTaskInput(e.target.value)}
                              placeholder="+ Add pending task & press Enter"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-2 py-1 text-[11px]"
                            />
                          </form>
                        </div>

                        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
                          <div className="font-medium text-rose-500">Known Bugs</div>
                          <ul className="space-y-1 text-[11px]">
                            {activeProj.knownBugs.map((b, i) => (
                              <li key={i} className="flex justify-between gap-2">
                                <span>• {b}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    store.updateProject(activeProj.id, {
                                      knownBugs: activeProj.knownBugs.filter((_, idx) => idx !== i),
                                    })
                                  }
                                  className="text-slate-400"
                                >
                                  Fixed
                                </button>
                              </li>
                            ))}
                          </ul>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!bugInput.trim()) return;
                              store.updateProject(activeProj.id, {
                                knownBugs: [...activeProj.knownBugs, bugInput.trim()],
                              });
                              setBugInput("");
                            }}
                          >
                            <input
                              type="text"
                              value={bugInput}
                              onChange={(e) => setBugInput(e.target.value)}
                              placeholder="+ Log bug & press Enter"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-2 py-1 text-[11px]"
                            />
                          </form>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                {tab === "files" ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-500">
                        Index documents and source files strictly inside{" "}
                        <strong>{activeProj.name}</strong>. Files are extracted locally and treated
                        as untrusted reference data.
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept={ALLOWED_DOCUMENT_EXTENSIONS.join(",")}
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files ?? []);
                          e.target.value = "";
                          for (const file of files) {
                            const check = validateDocumentFile(file.name, file.size);
                            if (!check.valid) {
                              store.notify(check.reason ?? `Skipped ${file.name}`);
                              continue;
                            }
                            const buf = await file.arrayBuffer();
                            const ext = extractTextLocallyFromBytes(file.name, new Uint8Array(buf));
                            store.indexProjectFile(activeProj.id, {
                              fileName: file.name,
                              mimeType: file.type || "text/plain",
                              sizeBytes: file.size,
                              extractedText: ext.text,
                            });
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 font-medium text-slate-950"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Index files
                      </button>
                    </div>

                    {(() => {
                      const projFiles = store.memoryData.fileReferences.filter(
                        (f) => f.projectId === activeProj.id,
                      );
                      if (projFiles.length === 0) {
                        return (
                          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-[11px] text-slate-400">
                            No files indexed in this project yet.
                          </div>
                        );
                      }
                      return (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-800">
                          {projFiles.map((f) => (
                            <div
                              key={f.id}
                              className="p-3 flex items-start justify-between gap-3 text-[11px]"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-medium truncate flex items-center gap-2">
                                  <span>{f.fileName}</span>
                                  <span className="text-[10px] text-slate-400 tabular-nums">
                                    {formatBytes(f.sizeBytes)} · Hash {f.contentHash}
                                  </span>
                                </div>
                                <p className="text-slate-500 line-clamp-2">{f.summary}</p>
                                <div className="text-[10px] text-slate-400">
                                  Indexed {new Date(f.indexedAt).toLocaleString()}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  title="Re-index updated file"
                                  onClick={() => fileInputRef.current?.click()}
                                  className="rounded-lg p-1.5 text-slate-400 hover:text-cyan-400"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Remove from project index"
                                  onClick={() => store.removeProjectFileReference(f.id)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                ) : null}

                {tab === "timeline" ? (
                  <div className="space-y-4">
                    <form onSubmit={handleAddTimeline} className="flex flex-wrap gap-2">
                      <select
                        value={tlType}
                        onChange={(e) => setTlType(e.target.value as ProjectTimelineEventType)}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2 py-1.5"
                      >
                        <option value="decision-made">Decision</option>
                        <option value="feature-requested">Feature requested</option>
                        <option value="feature-implemented">Feature implemented</option>
                        <option value="architecture-changed">Architecture changed</option>
                        <option value="bug-discovered">Bug discovered</option>
                        <option value="bug-fixed">Bug fixed</option>
                        <option value="phase-completed">Phase completed</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={tlTitle}
                        onChange={(e) => setTlTitle(e.target.value)}
                        placeholder="Milestone title"
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-2.5 py-1.5"
                      />
                      <input
                        type="text"
                        value={tlDetail}
                        onChange={(e) => setTlDetail(e.target.value)}
                        placeholder="Details (optional)"
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent px-2.5 py-1.5"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 font-medium text-slate-950"
                      >
                        Log event
                      </button>
                    </form>

                    <div className="space-y-2 border-l-2 border-slate-200 dark:border-slate-800 pl-4">
                      {projTimeline.map((ev) => (
                        <div key={ev.id} className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-400">
                              {ev.eventType}
                            </span>
                            <span className="font-medium">{ev.title}</span>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {new Date(ev.createdAt).toLocaleString()}
                            </span>
                          </div>
                          {ev.detail ? (
                            <p className="text-[11px] text-slate-500">{ev.detail}</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {tab === "graph" && graph ? (
                  <div className="space-y-3">
                    <p className="text-[11px] text-slate-500">
                      Connected relationships between {activeProj.name}, technologies, decisions,
                      features, bugs, files, and conversations ({graph.nodes.length} nodes ·{" "}
                      {graph.edges.length} links).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {graph.nodes.map((node) => (
                        <div
                          key={node.id}
                          className={`rounded-xl border px-3 py-1.5 text-[11px] ${
                            node.kind === "project"
                              ? "border-emerald-500/40 bg-emerald-500/12 font-semibold"
                              : node.kind === "tech"
                                ? "border-cyan-500/35 bg-cyan-500/10"
                                : node.kind === "bug"
                                  ? "border-rose-500/35 bg-rose-500/10"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17]"
                          }`}
                        >
                          <span className="text-[9px] uppercase tracking-wider text-slate-400 mr-1.5">
                            {node.kind}
                          </span>
                          <span>{node.label}</span>
                        </div>
                      ))}
                    </div>
                    {graph.edges.length > 0 ? (
                      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-1 max-h-48 overflow-y-auto text-[11px] text-slate-500">
                        {graph.edges.map((edge, idx) => (
                          <div key={idx}>
                            <code>{edge.from}</code> →{" "}
                            <span className="text-cyan-400">[{edge.relation}]</span> →{" "}
                            <code>{edge.to}</code>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <FolderKanban className="h-7 w-7 mx-auto opacity-70" />
                <p>Select or create a project to organize project-isolated AI memory.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
