import React, { useMemo, useState } from "react";
import type { PromptTemplate } from "@std-quora/shared";
import { BookMarked, Check, Edit3, Plus, Search, Trash2, X } from "lucide-react";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";

function extractVariables(content: string): string[] {
  const seen = new Set<string>();
  const vars: string[] = [];
  const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const key = match[1];
    if (key && !seen.has(key)) {
      seen.add(key);
      vars.push(key);
    }
  }
  return vars;
}

function interpolateTemplate(content: string, values: Record<string, string>): string {
  return content.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_full, key: string) => {
    const val = values[key];
    return val !== undefined && val !== "" ? val : `{{${key}}}`;
  });
}

export function PromptLibraryModal({
  open,
  onClose,
  store,
  onInsertPrompt,
}: {
  open: boolean;
  onClose: () => void;
  store: WorkspaceStore;
  onInsertPrompt: (text: string) => void;
}): React.ReactElement | null {
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    () => store.promptLibrary[0]?.id ?? null,
  );
  const [varValues, setVarValues] = useState<Record<string, string>>({});

  // Create / Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [tagsDraft, setTagsDraft] = useState("");
  const [contentDraft, setContentDraft] = useState("");

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of store.promptLibrary) {
      for (const t of p.tags) set.add(t);
    }
    return ["all", ...Array.from(set).sort()];
  }, [store.promptLibrary]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.promptLibrary.filter((p) => {
      if (activeTag !== "all" && !p.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.tags.some((t) => t.includes(q))
      );
    });
  }, [activeTag, query, store.promptLibrary]);

  if (!open) return null;

  const selectedTemplate: PromptTemplate | null =
    filtered.find((p) => p.id === selectedId) ?? filtered[0] ?? null;

  const templateVars = selectedTemplate ? extractVariables(selectedTemplate.content) : [];
  const resolvedPreview = selectedTemplate
    ? interpolateTemplate(selectedTemplate.content, varValues)
    : "";

  const startCreate = (): void => {
    setEditingId(null);
    setTitleDraft("");
    setDescDraft("");
    setTagsDraft("");
    setContentDraft("");
    setShowForm(true);
  };

  const startEdit = (tmpl: PromptTemplate): void => {
    setEditingId(tmpl.id);
    setTitleDraft(tmpl.title);
    setDescDraft(tmpl.description);
    setTagsDraft(tmpl.tags.join(", "));
    setContentDraft(tmpl.content);
    setShowForm(true);
  };

  const handleSaveForm = (e: React.FormEvent): void => {
    e.preventDefault();
    const tags = tagsDraft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (editingId) {
      const ok = store.updatePromptTemplate(editingId, {
        title: titleDraft,
        description: descDraft,
        tags,
        content: contentDraft,
      });
      if (ok) {
        setSelectedId(editingId);
        setShowForm(false);
        setEditingId(null);
      }
    } else {
      const created = store.addPromptTemplate({
        title: titleDraft,
        description: descDraft,
        tags,
        content: contentDraft,
      });
      if (created) {
        setSelectedId(created.id);
        setShowForm(false);
      }
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[80vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold">Prompt Library</h3>
            <span className="text-[11px] text-slate-400">({store.promptLibrary.length})</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-medium text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              New template
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close prompt library"
              className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left: search & template list */}
          <aside className="md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/70 dark:border-slate-800/70 flex flex-col bg-slate-50/50 dark:bg-[#0d121d]">
            <div className="p-3 space-y-2 border-b border-slate-200/70 dark:border-slate-800/70">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search templates..."
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(tag)}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-medium border transition-colors ${
                      activeTag === tag
                        ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-400"
                        : "border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-[11px] text-slate-400">
                  No matching prompt templates.
                </p>
              ) : (
                filtered.map((p) => {
                  const active = selectedTemplate?.id === p.id && !showForm;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setSelectedId(p.id);
                        setVarValues({});
                      }}
                      className={`w-full text-left rounded-xl px-3 py-2 transition-colors ${
                        active
                          ? "bg-slate-200/80 dark:bg-slate-800 text-slate-950 dark:text-slate-50 font-medium"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <div className="truncate">{p.title}</div>
                      {p.description ? (
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {p.description}
                        </div>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: form or variable fill & insert */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5">
            {showForm ? (
              <form onSubmit={handleSaveForm} className="space-y-3">
                <div className="text-sm font-medium">
                  {editingId ? "Edit prompt template" : "Create prompt template"}
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    placeholder="Title (e.g. Incident Postmortem)"
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                  />
                  <input
                    type="text"
                    value={tagsDraft}
                    onChange={(e) => setTagsDraft(e.target.value)}
                    placeholder="Tags (comma-separated: code, ops)"
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                  />
                </div>
                <input
                  type="text"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                />
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">
                    Template body (use {"{{variable}}"} for reusable placeholders)
                  </label>
                  <textarea
                    required
                    rows={8}
                    value={contentDraft}
                    onChange={(e) => setContentDraft(e.target.value)}
                    placeholder="Summarize {{topic}} with focus on {{audience}}..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 font-mono text-[11px] resize-y"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 font-medium text-slate-950"
                  >
                    {editingId ? "Update template" : "Save template"}
                  </button>
                </div>
              </form>
            ) : selectedTemplate ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold">{selectedTemplate.title}</h4>
                    {selectedTemplate.description ? (
                      <p className="text-slate-400 mt-0.5">{selectedTemplate.description}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(selectedTemplate)}
                      title="Edit template"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] hover:border-cyan-500/40"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => store.deletePromptTemplate(selectedTemplate.id)}
                      title="Delete template"
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {templateVars.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] p-3.5 space-y-2.5">
                    <div className="text-[11px] font-medium text-cyan-400">
                      Fill placeholders ({templateVars.length})
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {templateVars.map((v) => (
                        <label key={v} className="space-y-1">
                          <span className="text-[11px] font-mono text-slate-400">{`{{${v}}}`}</span>
                          <input
                            type="text"
                            value={varValues[v] ?? ""}
                            onChange={(e) =>
                              setVarValues((prev) => ({ ...prev, [v]: e.target.value }))
                            }
                            placeholder={`Enter ${v}...`}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-400">Composer preview</div>
                  <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] p-3 whitespace-pre-wrap font-mono text-[11px] max-h-60 overflow-y-auto">
                    {resolvedPreview}
                  </pre>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onInsertPrompt(resolvedPreview);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-medium text-slate-950"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Insert into composer
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <p>No prompt templates saved.</p>
                <button
                  type="button"
                  onClick={startCreate}
                  className="text-cyan-400 hover:underline"
                >
                  Create your first template
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
