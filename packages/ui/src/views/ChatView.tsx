import React, { useEffect, useRef, useState } from "react";
import {
  chunkDocumentText,
  extractTextLocallyFromBytes,
  validateDocumentFile,
} from "@std-quora/core";
import { PROVIDER_REGISTRY } from "@std-quora/providers";
import type { AiMode, NeutralMessagePart } from "@std-quora/shared";
import {
  Brain,
  Check,
  Clock,
  Columns2,
  Copy,
  Download,
  Edit3,
  FileText,
  FolderKanban,
  ImagePlus,
  KeyRound,
  MoreHorizontal,
  Paperclip,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { BrandIcon } from "../components/BrandIcon.tsx";
import { SafeMessageContent } from "../components/CodeBlock.tsx";
import { ProjectWorkspaceModal } from "../components/ProjectWorkspaceModal.tsx";
import { estimateConversationTokens, type WorkspaceStore } from "../state/useWorkspaceStore.ts";

const COMPOSER_MODES: Array<{ id: AiMode; label: string }> = [
  { id: "smart", label: "Smart" },
  { id: "low", label: "Low" },
  { id: "manual", label: "Manual" },
];

export function ChatView({
  store,
  onOpenExport,
  onRequestDeleteChat,
}: {
  store: WorkspaceStore;
  onOpenExport?: () => void;
  onRequestDeleteChat?: (conversationId: string) => void;
}): React.ReactElement {
  const [composerText, setComposerText] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<NeutralMessagePart[]>([]);
  const [imageGenMode, setImageGenMode] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [regenMenuForId, setRegenMenuForId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [renamingHeader, setRenamingHeader] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState("");
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [contextPreviewOpen, setContextPreviewOpen] = useState(false);
  const [disabledContextIds, setDisabledContextIds] = useState<Set<string>>(new Set());
  const [inspectedMemoryMsgId, setInspectedMemoryMsgId] = useState<string | null>(null);
  const [arenaPickerOpen, setArenaPickerOpen] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const estimatedTokens = estimateConversationTokens(store.activeMessages);
  const rawMode = store.activeConversation?.mode ?? store.defaultMode;
  const activeMode: AiMode = rawMode === "auto" ? "smart" : rawMode;
  const lastMsgText =
    store.activeMessages[store.activeMessages.length - 1]?.parts.find((p) => p.type === "text")
      ?.text ?? "";

  useEffect(() => {
    if (!store.settings.autoScroll) return;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    messagesEndRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, [
    store.settings.autoScroll,
    store.activeConversation?.id,
    store.activeMessages.length,
    lastMsgText,
  ]);

  useEffect(() => {
    const closeMenus = (): void => {
      setHeaderMenuOpen(false);
      setRegenMenuForId(null);
    };
    if (headerMenuOpen || regenMenuForId) {
      window.addEventListener("click", closeMenus);
      return () => window.removeEventListener("click", closeMenus);
    }
  }, [headerMenuOpen, regenMenuForId]);

  const handleSend = (e?: React.FormEvent): void => {
    e?.preventDefault();
    if (!composerText.trim() && pendingAttachments.length === 0) return;
    if (store.arenaModeEnabled) {
      void store.runArenaComparison(
        composerText,
        pendingAttachments,
        undefined,
        disabledContextIds,
      );
    } else {
      store.sendMockMessage(composerText, pendingAttachments, {
        forceImageGeneration: imageGenMode,
        disabledContextIds,
      });
    }
    setComposerText("");
    setPendingAttachments([]);
    setImageGenMode(false);
    setContextPreviewOpen(false);
    setArenaPickerOpen(false);
    setDisabledContextIds(new Set());
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      }
      messagesEndRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
    });
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      store.notify("Select a PNG, JPEG, or WebP image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      setPendingAttachments((prev) => [
        ...prev,
        {
          type: "image",
          attachmentId: `att-${Date.now()}`,
          mimeType: file.type,
          dataRef: dataUrl,
        },
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const validation = validateDocumentFile(file.name, file.size);
    if (!validation.valid) {
      store.notify(validation.reason ?? "Unsupported document format.");
      return;
    }
    const buffer = await file.arrayBuffer();
    const extracted = extractTextLocallyFromBytes(file.name, new Uint8Array(buffer));
    const chunks = chunkDocumentText(extracted.text, 4000);
    setPendingAttachments((prev) => [
      ...prev,
      {
        type: "document",
        attachmentId: `att-${Date.now()}`,
        title: file.name,
        extractedText: extracted.text.slice(0, 12000),
        pageCount: extracted.pageCount || chunks.length,
      },
    ]);
    store.notify(`Attached ${file.name}`);
  };

  const textChatModels = store.models.filter((m) => !m.imageGeneration);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* Restraint Header Bar */}
      <header className="flex items-center justify-between gap-3 px-4 md:px-6 py-2.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/70 dark:bg-[#101622]/70 backdrop-blur-xs shrink-0">
        <div className="min-w-0 flex items-center gap-2">
          {renamingHeader && store.activeConversation ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                store.renameConversation(store.activeConversation!.id, headerTitleDraft);
                setRenamingHeader(false);
              }}
            >
              <input
                type="text"
                autoFocus
                value={headerTitleDraft}
                onChange={(e) => setHeaderTitleDraft(e.target.value)}
                onBlur={() => {
                  if (headerTitleDraft.trim()) {
                    store.renameConversation(store.activeConversation!.id, headerTitleDraft);
                  }
                  setRenamingHeader(false);
                }}
                className="rounded-lg border border-cyan-500/50 bg-white dark:bg-[#0b0f17] px-2 py-0.5 text-sm font-medium focus:outline-none"
              />
            </form>
          ) : (
            <h2 className="text-[13px] font-medium truncate text-slate-900 dark:text-slate-100">
              {store.activeConversation?.title ?? "New chat"}
            </h2>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 relative">
          <select
            value={store.activePersona.id}
            onChange={(e) => store.setConversationPersona(e.target.value)}
            aria-label="Assistant persona"
            className="max-w-[140px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300"
          >
            {store.allPersonas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {store.memoryData.projects.length > 0 && store.activeConversation ? (
            <select
              value={store.activeConversation.projectId ?? ""}
              onChange={(e) =>
                store.setConversationProject(store.activeConversation!.id, e.target.value || null)
              }
              aria-label="Conversation project"
              className="max-w-[140px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300"
            >
              <option value="">No project</option>
              {store.memoryData.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            onClick={() => setProjectModalOpen(true)}
            title="Projects, timeline & knowledge graph"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-400 transition-colors"
          >
            <FolderKanban className="h-3 w-3" />
            <span className="hidden sm:inline">Projects</span>
          </button>

          {!store.hasAnyConfiguredKey ? (
            <button
              type="button"
              onClick={() => store.setActiveSection("connections")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-400 transition-colors"
            >
              <KeyRound className="h-3 w-3" />
              API Keys
            </button>
          ) : null}

          <span className="text-[11px] text-slate-400 tabular-nums">~{estimatedTokens} tok</span>

          {store.activeConversation ? (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setHeaderMenuOpen(!headerMenuOpen);
                }}
                aria-label="Conversation menu"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {headerMenuOpen ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-8 z-40 w-48 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1 shadow-xl text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setHeaderTitleDraft(store.activeConversation!.title);
                      setRenamingHeader(true);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                    Rename chat
                  </button>
                  {onOpenExport ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        onOpenExport();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 text-slate-400" />
                      Export chat...
                    </button>
                  ) : null}
                  {onRequestDeleteChat ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        onRequestDeleteChat(store.activeConversation!.id);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete chat
                    </button>
                  ) : null}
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
                        store.setConversationRetention(store.activeConversation!.id, opt.value);
                        setHeaderMenuOpen(false);
                      }}
                      className={`w-full text-left rounded-lg px-2.5 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        (store.activeConversation!.retentionDays === undefined
                          ? 3
                          : store.activeConversation!.retentionDays) === opt.value
                          ? "text-emerald-500 font-medium"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </header>

      {/* Main Message Stream */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
        <div
          className={`${
            store.settings.messageWidth === "narrow"
              ? "max-w-2xl"
              : store.settings.messageWidth === "wide"
                ? "max-w-5xl"
                : "max-w-3xl"
          } mx-auto`}
        >
          {store.activeMessages.length === 0 ? (
            <div className="py-16 md:py-24 flex flex-col items-center text-center space-y-5">
              <BrandIcon className="h-11 w-11 opacity-90" />
              <div className="space-y-1.5 max-w-sm">
                <h3 className="text-lg font-medium tracking-tight text-slate-900 dark:text-slate-100">
                  {store.profile?.displayName
                    ? `How can I help, ${store.profile.displayName}?`
                    : "Start a conversation"}
                </h3>
                {!store.hasAnyConfiguredKey ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add or restore an API key to begin.
                  </p>
                ) : null}
              </div>

              {!store.hasAnyConfiguredKey ? (
                <button
                  type="button"
                  onClick={() => store.setActiveSection("connections")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-medium text-slate-950 transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Configure API Keys
                </button>
              ) : null}
            </div>
          ) : (
            <div className={store.settings.density === "compact" ? "space-y-4" : "space-y-7"}>
              {store.activeMessages.map((msg) => {
                const isUser = msg.role === "user";
                const textPart = msg.parts.find((p) => p.type === "text")?.text ?? "";
                const imageParts = msg.parts.filter((p) => p.type === "image");
                const docParts = msg.parts.filter((p) => p.type === "document");
                const usedModel = store.models.find((m) => m.id === msg.modelId);

                return (
                  <div
                    key={msg.id}
                    className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    {isUser ? (
                      <div className="max-w-[78%] rounded-2xl rounded-br-md border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-[#151c2c] px-4 py-2.5 text-[14.5px] leading-relaxed text-slate-900 dark:text-slate-100 shadow-2xs">
                        {editingMsgId === msg.id ? (
                          <div className="space-y-2 min-w-[260px]">
                            <textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              rows={3}
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  store.editUserPrompt(msg.id, editingText);
                                  setEditingMsgId(null);
                                }}
                                className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-slate-950"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="whitespace-pre-wrap break-words">{textPart}</p>
                            {imageParts.length > 0 || docParts.length > 0 ? (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {imageParts.map((part, idx) => (
                                  <img
                                    key={idx}
                                    src={part.dataRef}
                                    alt="Attached"
                                    className="max-h-40 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                                  />
                                ))}
                                {docParts.map((part, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center gap-1 rounded-md bg-white/80 dark:bg-slate-900/80 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                                  >
                                    <FileText className="h-3 w-3 text-cyan-500" />
                                    {part.title}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : (
                      /* Natural editorial formatting for assistant replies (no heavy outer box) */
                      <div className="w-full space-y-3 pl-0.5">
                        {imageParts.length > 0 ? (
                          <div className="space-y-2">
                            {imageParts.map((part, idx) => (
                              <div key={idx} className="relative inline-block">
                                <img
                                  src={part.dataRef}
                                  alt="Generated output"
                                  className="max-h-96 rounded-xl border border-slate-200 dark:border-slate-800 object-contain bg-slate-950 shadow-sm"
                                />
                                <a
                                  href={part.dataRef}
                                  download={`stdquora-image-${idx + 1}.png`}
                                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-cyan-500 hover:underline"
                                >
                                  <Download className="h-3 w-3" />
                                  Save image
                                </a>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {textPart ? (
                          <SafeMessageContent text={textPart} />
                        ) : imageParts.length === 0 ? (
                          <p className="text-sm text-slate-400">...</p>
                        ) : null}
                      </div>
                    )}

                    {/* Subtle Action Toolbar */}
                    <div
                      className={`mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400 ${
                        isUser
                          ? "opacity-0 group-hover:opacity-100 transition-opacity pr-1"
                          : "pl-0.5"
                      }`}
                    >
                      {store.settings.showTimestamps ? (
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      ) : null}
                      {isUser ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingText(textPart);
                          }}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                      ) : (
                        <>
                          {store.settings.showModelInfo ? (
                            <span className="font-medium text-slate-500 dark:text-slate-400">
                              {usedModel?.displayName ?? msg.modelId ?? "Model"}
                            </span>
                          ) : null}

                          {textPart ? (
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(textPart);
                                setCopiedId(msg.id);
                                setTimeout(() => setCopiedId(null), 1400);
                              }}
                              className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedId === msg.id ? "Copied" : "Copy"}
                            </button>
                          ) : null}

                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRegenMenuForId((curr) => (curr === msg.id ? null : msg.id));
                              }}
                              className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Regenerate
                            </button>

                            {regenMenuForId === msg.id ? (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute left-0 bottom-6 z-30 w-64 max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1 shadow-xl"
                              >
                                {textChatModels.map((candidate) => (
                                  <button
                                    key={candidate.id}
                                    type="button"
                                    onClick={() => {
                                      setRegenMenuForId(null);
                                      store.regenerateWithModel(msg.id, candidate.id);
                                    }}
                                    className="w-full text-left rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                                  >
                                    <span className="truncate">{candidate.displayName}</span>
                                    <span className="text-[10px] text-slate-400 shrink-0">
                                      {candidate.providerId}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          {store.settings.showMemoryUsageBadge !== false &&
                          (msg.retrievedMemoryIds?.length ?? 0) > 0 ? (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInspectedMemoryMsgId((curr) =>
                                    curr === msg.id ? null : msg.id,
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-cyan-500/10 border border-cyan-500/25 px-1.5 py-0.5 text-[10px] text-cyan-500 hover:bg-cyan-500/15"
                              >
                                <Brain className="h-2.5 w-2.5" />
                                Memory ({msg.retrievedMemoryIds!.length})
                              </button>

                              {inspectedMemoryMsgId === msg.id ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute left-0 bottom-6 z-30 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-3 shadow-xl space-y-1.5 text-[11px]"
                                >
                                  <div className="font-medium text-slate-700 dark:text-slate-200">
                                    Retrieved context ({msg.contextTokensUsed ?? 0} tok)
                                  </div>
                                  {msg.retrievedMemoryIds!.map((mid) => {
                                    const m = store.memoryData.memories.find((x) => x.id === mid);
                                    return (
                                      <div
                                        key={mid}
                                        className="rounded-lg border border-slate-200/70 dark:border-slate-800 p-1.5"
                                      >
                                        <span className="text-cyan-400 font-medium">
                                          [{m?.scope ?? "memory"}]
                                        </span>{" "}
                                        <span className="text-slate-600 dark:text-slate-300">
                                          {m?.content ?? mid}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Side-by-Side Arena Comparison View */}
          {store.arenaComparison ? (
            <div className="mt-6 space-y-3 rounded-2xl border border-cyan-500/30 bg-white/70 dark:bg-[#101622]/90 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
                  <Columns2 className="h-4 w-4" />
                  <span>
                    Side-by-Side Model Comparison ({store.arenaComparison.results.length} models)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={store.dismissArenaComparison}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Dismiss
                </button>
              </div>

              <div
                className={`grid gap-3 ${
                  store.arenaComparison.results.length === 2
                    ? "md:grid-cols-2"
                    : "md:grid-cols-2 lg:grid-cols-3"
                }`}
              >
                {store.arenaComparison.results.map((res) => (
                  <div
                    key={res.modelId}
                    className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{res.modelName}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {res.providerId} · {res.connectionLabel}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-medium ${
                          res.status === "done"
                            ? "text-emerald-500"
                            : res.status === "error"
                              ? "text-rose-500"
                              : "text-cyan-400"
                        }`}
                      >
                        {res.status === "streaming"
                          ? "Streaming..."
                          : res.status === "done"
                            ? `${res.tokens ?? 0} tok`
                            : "Error"}
                      </span>
                    </div>

                    <div className="flex-1 max-h-80 overflow-y-auto text-xs">
                      {res.error ? (
                        <p className="text-rose-500">{res.error}</p>
                      ) : res.text ? (
                        <SafeMessageContent text={res.text} />
                      ) : (
                        <p className="text-slate-400">Waiting for response...</p>
                      )}
                    </div>

                    {res.status === "done" ? (
                      <button
                        type="button"
                        onClick={() => store.acceptArenaResult(res.modelId)}
                        className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 py-1.5 text-xs font-medium text-slate-950 transition-colors"
                      >
                        Use this reply
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Refined Composer (with Android safe-area bottom inset) */}
      <div className="px-3 md:px-6 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2 shrink-0">
        <form
          onSubmit={handleSend}
          className={`${
            store.settings.messageWidth === "narrow"
              ? "max-w-2xl"
              : store.settings.messageWidth === "wide"
                ? "max-w-5xl"
                : "max-w-3xl"
          } mx-auto rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#101622] px-3.5 py-3 shadow-sm focus-within:border-cyan-500/50 transition-colors space-y-2.5`}
        >
          {pendingAttachments.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {pendingAttachments.map((att, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                >
                  {att.type === "image" ? "Image" : att.type === "document" ? att.title : "File"}
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-rose-500"
                    aria-label="Remove attachment"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <textarea
            value={composerText}
            onChange={(e) => setComposerText(e.target.value)}
            spellCheck={store.settings.spellcheck}
            onKeyDown={(e) => {
              if (store.settings.enterToSend) {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={2}
            placeholder={imageGenMode ? "Describe the image to generate..." : "Message..."}
            aria-label="Message input"
            className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Smart | Low | Manual */}
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-0.5 text-[11px]">
                {COMPOSER_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => store.setConversationMode(m.id)}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      activeMode === m.id
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-medium"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {activeMode === "manual" ? (
                <select
                  value={store.selectedModel.id}
                  onChange={(e) => store.switchModelMidChat(e.target.value)}
                  aria-label="Select model"
                  className="max-w-[220px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
                >
                  {PROVIDER_REGISTRY.map((prov) => {
                    const provModels = store.models.filter((m) => m.providerId === prov.id);
                    if (provModels.length === 0) return null;
                    return (
                      <optgroup key={prov.id} label={prov.displayName}>
                        {provModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              ) : null}

              <button
                type="button"
                onClick={() => setImageGenMode(!imageGenMode)}
                title="Generate image"
                aria-pressed={imageGenMode}
                className={`rounded-lg p-1.5 transition-colors ${
                  imageGenMode
                    ? "bg-cyan-500/15 text-cyan-500"
                    : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
                aria-label="Generate image"
              >
                <Wand2 className="h-4 w-4" />
              </button>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleImageFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Attach image"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                aria-label="Attach image"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <input
                ref={docInputRef}
                type="file"
                accept=".txt,.md,.json,.csv,.pdf,.docx"
                onChange={(e) => void handleDocFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                title="Attach document"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                aria-label="Attach document"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              {store.settings.memoryEnabled !== false ? (
                <button
                  type="button"
                  onClick={() => setContextPreviewOpen(!contextPreviewOpen)}
                  title="Smart Context Preview"
                  aria-pressed={contextPreviewOpen}
                  className={`rounded-lg p-1.5 transition-colors ${
                    contextPreviewOpen
                      ? "bg-cyan-500/15 text-cyan-400"
                      : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                  aria-label="Smart Context Preview"
                >
                  <Brain className="h-4 w-4" />
                </button>
              ) : null}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const next = !store.arenaModeEnabled;
                    store.setArenaModeEnabled(next);
                    if (next) setArenaPickerOpen(true);
                    else setArenaPickerOpen(false);
                  }}
                  title="Compare Models Side-by-Side (Arena Mode)"
                  aria-pressed={store.arenaModeEnabled}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                    store.arenaModeEnabled
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/35"
                      : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  <span>
                    Compare
                    {store.arenaModeEnabled ? ` (${store.arenaSelectedModelIds.length})` : ""}
                  </span>
                </button>

                {store.arenaModeEnabled && arenaPickerOpen ? (
                  <div className="absolute left-0 bottom-8 z-40 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-3 shadow-2xl space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Pick 2–4 models to compare</span>
                      <button
                        type="button"
                        onClick={() => setArenaPickerOpen(false)}
                        className="text-[11px] text-slate-400"
                      >
                        Done
                      </button>
                    </div>
                    <div className="max-h-52 overflow-y-auto space-y-1">
                      {textChatModels.map((m) => {
                        const checked = store.arenaSelectedModelIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  if (checked) {
                                    store.setArenaSelectedModelIds((prev) =>
                                      prev.filter((id) => id !== m.id),
                                    );
                                  } else if (store.arenaSelectedModelIds.length < 4) {
                                    store.setArenaSelectedModelIds((prev) => [...prev, m.id]);
                                  } else {
                                    store.notify("Compare up to 4 models at once.");
                                  }
                                }}
                              />
                              <span className="truncate">{m.displayName}</span>
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {m.providerId}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {store.isStreaming ? (
                <button
                  type="button"
                  onClick={store.stopStreaming}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-medium text-white transition-colors"
                >
                  <Square className="h-3 w-3" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!composerText.trim() && pendingAttachments.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-3.5 py-1.5 text-xs font-medium text-slate-950 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              )}
            </div>
          </div>

          {contextPreviewOpen ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-cyan-400">
                  Smart Context Preview (~
                  {store.previewOutgoingContext(composerText, disabledContextIds)
                    ?.tokensEstimated ?? 0}{" "}
                  / {store.settings.memoryContextBudgetTokens ?? 1800} tok)
                </span>
                <button
                  type="button"
                  onClick={() => setContextPreviewOpen(false)}
                  className="text-[11px] text-slate-400"
                >
                  Hide
                </button>
              </div>
              {(() => {
                const pkg = store.previewOutgoingContext(composerText);
                if (!pkg || pkg.previewItems.length === 0) {
                  return (
                    <p className="text-[11px] text-slate-400">
                      No active memories, project context, or file references matched this prompt.
                    </p>
                  );
                }
                return (
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {pkg.previewItems.map((item) => {
                      const excluded = disabledContextIds.has(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                            excluded
                              ? "border-slate-200/60 dark:border-slate-800 opacity-50"
                              : "border-cyan-500/25 bg-cyan-500/5"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={!excluded}
                            onChange={() =>
                              setDisabledContextIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.id)) next.delete(item.id);
                                else next.add(item.id);
                                return next;
                              })
                            }
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1 text-[11px]">
                            <div className="font-medium">
                              [{item.kind}] {item.title}{" "}
                              <span className="text-slate-400">({item.tokens} tok)</span>
                            </div>
                            <div className="text-slate-500 truncate">{item.detail}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          ) : null}
        </form>
      </div>

      <ProjectWorkspaceModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        store={store}
      />
    </div>
  );
}
