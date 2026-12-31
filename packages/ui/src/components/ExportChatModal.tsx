import React, { useState } from "react";
import type { Conversation } from "@std-quora/shared";
import { Download, FileText, X } from "lucide-react";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";
import { generateExportChatContent, type ExportChatFormat } from "../utils/exportChats.ts";
import { ToggleSwitch } from "./ToggleSwitch.tsx";

export function ExportChatModal({
  open,
  onClose,
  store,
  initialScope = "current",
}: {
  open: boolean;
  onClose: () => void;
  store: WorkspaceStore;
  initialScope?: "current" | "selected" | "all";
}): React.ReactElement | null {
  const [format, setFormat] = useState<ExportChatFormat>("md");
  const [scope, setScope] = useState<"current" | "selected" | "all">(initialScope);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() =>
    store.activeConversation ? new Set([store.activeConversation.id]) : new Set(),
  );
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [includeModel, setIncludeModel] = useState(true);
  const [includeProvider, setIncludeProvider] = useState(true);
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [exporting, setExporting] = useState(false);

  if (!open) return null;

  const targetConversations: Conversation[] =
    scope === "current"
      ? store.activeConversation
        ? [store.activeConversation]
        : []
      : scope === "selected"
        ? store.conversations.filter((c) => selectedIds.has(c.id))
        : store.conversations;

  const toggleConv = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExport = async (): Promise<void> => {
    if (targetConversations.length === 0) {
      store.notify("No conversations selected for export.");
      return;
    }
    setExporting(true);
    try {
      const content = generateExportChatContent({
        format,
        conversations: targetConversations,
        messages: store.messages,
        models: store.models,
        includeTimestamps,
        includeModel,
        includeProvider,
        includeAttachments,
      });

      const baseSlug =
        targetConversations.length === 1
          ? targetConversations[0]!.title.replace(/[^\w-]+/g, "_").slice(0, 36) || "chat"
          : `stdquora-chats-${new Date().toISOString().slice(0, 10)}`;
      const defaultFilename = `${baseSlug}.${format}`;

      const result = await store.saveExportedDocument({
        defaultFilename,
        format,
        content,
      });
      if (result.saved) {
        onClose();
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-chat-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-cyan-500" />
            <h3 id="export-chat-title" className="text-sm font-semibold">
              Export Chat
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close export dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="space-y-1.5">
            <span className="font-medium block">Format</span>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: "md", label: "Markdown" },
                  { id: "txt", label: "Text" },
                  { id: "pdf", label: "PDF" },
                  { id: "json", label: "JSON" },
                  { id: "html", label: "HTML" },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setFormat(fmt.id)}
                  className={`rounded-xl border py-2 font-medium transition-colors ${
                    format === fmt.id
                      ? "border-cyan-500 bg-cyan-500/12 text-cyan-500"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="font-medium block">Scope</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "current", label: "Current chat" },
                  { id: "selected", label: "Selected" },
                  { id: "all", label: `All (${store.conversations.length})` },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScope(s.id)}
                  className={`rounded-xl border py-2 font-medium transition-colors ${
                    scope === s.id
                      ? "border-emerald-500 bg-emerald-500/12 text-emerald-500"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {scope === "selected" ? (
            <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-2 space-y-1">
              {store.conversations.map((conv) => (
                <label
                  key={conv.id}
                  className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(conv.id)}
                    onChange={() => toggleConv(conv.id)}
                  />
                  <span className="truncate">{conv.title}</span>
                </label>
              ))}
            </div>
          ) : null}

          <div className="space-y-2.5 pt-1">
            <span className="font-medium block">Include metadata</span>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-slate-800/70 px-2.5 py-2">
                <span>Timestamps</span>
                <ToggleSwitch
                  label="Include timestamps"
                  checked={includeTimestamps}
                  onChange={setIncludeTimestamps}
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-slate-800/70 px-2.5 py-2">
                <span>Model names</span>
                <ToggleSwitch
                  label="Include model names"
                  checked={includeModel}
                  onChange={setIncludeModel}
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-slate-800/70 px-2.5 py-2">
                <span>Provider names</span>
                <ToggleSwitch
                  label="Include provider names"
                  checked={includeProvider}
                  onChange={setIncludeProvider}
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-slate-800/70 px-2.5 py-2">
                <span>Attachments</span>
                <ToggleSwitch
                  label="Include attachment references"
                  checked={includeAttachments}
                  onChange={setIncludeAttachments}
                />
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            API credentials and authentication tokens are never included in conversation exports.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800/80">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={exporting || targetConversations.length === 0}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-medium text-slate-950 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
