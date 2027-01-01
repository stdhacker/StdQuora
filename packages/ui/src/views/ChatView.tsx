import React, { useEffect, useRef, useState } from "react";
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  chunkDocumentText,
  extractTextLocallyFromBytes,
  formatBytes,
  isImageFileCandidate,
  validateDocumentFile,
  validateImageFile,
} from "@std-quora/core";
import type { AiMode, NeutralMessagePart } from "@std-quora/shared";
import {
  AlertTriangle,
  BookMarked,
  Brain,
  Check,
  ChevronDown,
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
  Scale,
  Send,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  Workflow,
  X,
} from "lucide-react";
import { BrandIcon } from "../components/BrandIcon.tsx";
import { SafeMessageContent } from "../components/CodeBlock.tsx";
import { ModelPickerPopover } from "../components/ModelPickerPopover.tsx";
import { ProjectWorkspaceModal } from "../components/ProjectWorkspaceModal.tsx";
import { PromptLibraryModal } from "../components/PromptLibraryModal.tsx";
import { WorkflowModal } from "../components/WorkflowModal.tsx";
import { estimateConversationTokens, type WorkspaceStore } from "../state/useWorkspaceStore.ts";

const DRAFTS_STORAGE_KEY = "stdquora.drafts.v1";

function loadSavedDraft(conversationId: string): string {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as Record<string, string>;
    return typeof parsed[conversationId] === "string" ? parsed[conversationId]! : "";
  } catch {
    return "";
  }
}

function saveDraft(conversationId: string, text: string): void {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    if (text.trim()) {
      parsed[conversationId] = text;
    } else {
      delete parsed[conversationId];
    }
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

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
  const [personaMenuOpen, setPersonaMenuOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [mobileModeMenuOpen, setMobileModeMenuOpen] = useState(false);
  const [renamingHeader, setRenamingHeader] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState("");
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [contextPreviewOpen, setContextPreviewOpen] = useState(false);
  const [disabledContextIds, setDisabledContextIds] = useState<Set<string>>(new Set());
  const [inspectedMemoryMsgId, setInspectedMemoryMsgId] = useState<string | null>(null);
  const [arenaPickerOpen, setArenaPickerOpen] = useState(false);
  const [arenaSubMode, setArenaSubMode] = useState<"compare" | "debate">("compare");
  const [debateRounds, setDebateRounds] = useState<2 | 3>(2);
  const [councilEvaluatorId, setCouncilEvaluatorId] = useState("");
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [workflowInitialTab, setWorkflowInitialTab] = useState<"workflow" | "research" | "diff">(
    "workflow",
  );
  const [dragActive, setDragActive] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [generatingImagePending, setGeneratingImagePending] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const dragDepthRef = useRef(0);

  const draftKey = store.activeConversation?.id ?? "__new__";
  const estimatedTokens = estimateConversationTokens(store.activeMessages);
  const rawMode = store.activeConversation?.mode ?? store.defaultMode;
  const activeMode: AiMode = rawMode === "auto" ? "smart" : rawMode;
  const lastMsgText =
    store.activeMessages[store.activeMessages.length - 1]?.parts.find((p) => p.type === "text")
      ?.text ?? "";

  useEffect(() => {
    setComposerText(loadSavedDraft(draftKey));
  }, [draftKey]);

  useEffect(() => {
    const consumePending = (detail: unknown): void => {
      if (detail === "prompts") setPromptLibraryOpen(true);
      else if (detail === "workflow" || detail === "research" || detail === "diff") {
        setWorkflowInitialTab(detail);
        setWorkflowModalOpen(true);
      }
    };
    const w = window as unknown as { __stdqPendingModal?: string };
    if (w.__stdqPendingModal) {
      consumePending(w.__stdqPendingModal);
      delete w.__stdqPendingModal;
    }
    const handler = (ev: Event): void => {
      consumePending((ev as CustomEvent).detail);
      delete w.__stdqPendingModal;
    };
    window.addEventListener("stdquora:open-modal", handler);
    return () => window.removeEventListener("stdquora:open-modal", handler);
  }, []);

  useEffect(() => {
    saveDraft(draftKey, composerText);
  }, [draftKey, composerText]);

  useEffect(() => {
    if (!store.isStreaming) {
      setGeneratingImagePending(false);
    }
  }, [store.isStreaming]);

  useEffect(() => {
    isNearBottomRef.current = true;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [store.activeConversation?.id]);

  useEffect(() => {
    if (!store.settings.autoScroll || !isNearBottomRef.current) return;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    messagesEndRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, [store.settings.autoScroll, store.activeMessages.length, lastMsgText]);

  useEffect(() => {
    const closeMenus = (): void => {
      setHeaderMenuOpen(false);
      setPersonaMenuOpen(false);
      setProjectMenuOpen(false);
      setMobileModeMenuOpen(false);
      setRegenMenuForId(null);
    };
    const onEsc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") closeMenus();
    };
    if (
      headerMenuOpen ||
      personaMenuOpen ||
      projectMenuOpen ||
      mobileModeMenuOpen ||
      regenMenuForId
    ) {
      window.addEventListener("click", closeMenus);
      window.addEventListener("keydown", onEsc);
      return () => {
        window.removeEventListener("click", closeMenus);
        window.removeEventListener("keydown", onEsc);
      };
    }
  }, [headerMenuOpen, mobileModeMenuOpen, personaMenuOpen, projectMenuOpen, regenMenuForId]);

  const handleSend = (e?: React.FormEvent): void => {
    e?.preventDefault();
    if (!composerText.trim() && pendingAttachments.length === 0) return;
    setAttachmentError(null);
    isNearBottomRef.current = true;
    const wantsImage =
      imageGenMode || /^\s*(?:generate|create|draw|make)\s+(?:an?\s+)?image\b/i.test(composerText);
    if (wantsImage && !store.arenaModeEnabled) {
      setGeneratingImagePending(true);
    }
    if (store.arenaModeEnabled) {
      if (arenaSubMode === "debate") {
        void store.runAiDebate({
          topic: composerText,
          modelIds: store.arenaSelectedModelIds,
          maxRounds: debateRounds,
        });
      } else {
        void store.runArenaComparison(
          composerText,
          pendingAttachments,
          undefined,
          disabledContextIds,
        );
      }
    } else {
      store.sendMockMessage(composerText, pendingAttachments, {
        forceImageGeneration: imageGenMode,
        disabledContextIds,
      });
    }
    setComposerText("");
    saveDraft(draftKey, "");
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

  const attachFile = async (file: File): Promise<void> => {
    setAttachmentError(null);
    if (isImageFileCandidate(file.name, file.type)) {
      const check = validateImageFile(file.name, file.type, file.size);
      if (!check.valid) {
        setAttachmentError(check.reason ?? "Unsupported image file.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === "string" ? reader.result : "";
        if (!dataUrl) {
          setAttachmentError(`Could not read image "${file.name}".`);
          return;
        }
        setPendingAttachments((prev) => [
          ...prev,
          {
            type: "image",
            attachmentId: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            mimeType: file.type || "image/png",
            dataRef: dataUrl,
            fileName: file.name,
            sizeBytes: file.size,
          },
        ]);
      };
      reader.onerror = () => setAttachmentError(`Failed reading image "${file.name}".`);
      reader.readAsDataURL(file);
      return;
    }

    const validation = validateDocumentFile(file.name, file.size);
    if (!validation.valid) {
      setAttachmentError(validation.reason ?? "Unsupported file format.");
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const extracted = extractTextLocallyFromBytes(file.name, new Uint8Array(buffer));
      const chunks = chunkDocumentText(extracted.text, 4000);
      setPendingAttachments((prev) => [
        ...prev,
        {
          type: "document",
          attachmentId: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: file.name,
          extractedText: extracted.text.slice(0, 12000),
          pageCount: extracted.pageCount || chunks.length,
          sizeBytes: file.size,
          ...(extracted.warning ? { extractionWarning: extracted.warning } : {}),
        },
      ]);
      if (extracted.warning) {
        setAttachmentError(extracted.warning);
      }
    } catch {
      setAttachmentError(`Could not read "${file.name}". Check file permissions or integrity.`);
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await attachFile(file);
  };

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await attachFile(file);
  };

  const hasPendingImage = pendingAttachments.some((p) => p.type === "image");
  const capabilityWarning =
    activeMode === "manual" && hasPendingImage && !store.selectedModel.vision
      ? `${store.selectedModel.displayName} does not support image attachments. Switch to Smart mode or pick a Vision model.`
      : activeMode === "manual" && imageGenMode && !store.selectedModel.imageGeneration
        ? `${store.selectedModel.displayName} is text-only and cannot generate images. Switch to Smart mode or pick an Image model.`
        : null;

  const textChatModels = store.models.filter((m) => !m.imageGeneration);

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepthRef.current += 1;
        setDragActive(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepthRef.current = 0;
        setDragActive(false);
        const files = Array.from(e.dataTransfer?.files ?? []);
        for (const f of files.slice(0, 5)) {
          void attachFile(f);
        }
      }}
      className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden"
    >
      {dragActive ? (
        <div className="pointer-events-none absolute inset-3 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed border-cyan-500/70 bg-cyan-500/10 backdrop-blur-xs">
          <div className="rounded-xl bg-white dark:bg-[#101622] border border-cyan-500/40 px-4 py-2.5 text-xs font-medium text-cyan-500 shadow-lg">
            Drop images, documents, or code files to attach
          </div>
        </div>
      ) : null}
      {/* Restraint Header Bar (z-30 ensures header popovers always stack above chat stream actions) */}
      <header className="relative z-30 flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-4 md:px-6 py-2.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/70 dark:bg-[#101622]/70 backdrop-blur-xs shrink-0">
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

        <div className="flex items-center gap-1.5 shrink-0 relative">
          {/* Custom Persona Popover (no native OS select) */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => {
                setPersonaMenuOpen((v) => !v);
                setProjectMenuOpen(false);
                setHeaderMenuOpen(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={personaMenuOpen}
              aria-label="Assistant persona"
              title={`Persona: ${store.activePersona.name}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0b0f17] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 transition-colors"
            >
              <Sparkles className="h-3 w-3 text-cyan-400 shrink-0" />
              <span className="max-w-[96px] sm:max-w-[148px] truncate">
                {store.activePersona.name}
              </span>
              <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
            </button>

            {personaMenuOpen ? (
              <div
                role="listbox"
                className="fixed inset-x-3 top-28 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-8 sm:w-68 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1.5 shadow-2xl space-y-0.5 text-xs"
              >
                <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  System Persona
                </div>
                {store.allPersonas.map((p) => {
                  const active = p.id === store.activePersona.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        store.setConversationPersona(p.id);
                        setPersonaMenuOpen(false);
                      }}
                      className={`w-full flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? "bg-emerald-500/10 text-emerald-500"
                          : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{p.name}</div>
                        {p.description ? (
                          <div className="text-[10px] text-slate-400 truncate">{p.description}</div>
                        ) : null}
                      </div>
                      {active ? <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Unified Custom Project & Workspaces Popover */}
          {(() => {
            const activeProjId =
              store.activeConversation?.projectId ?? store.pendingProjectId ?? null;
            const activeProj = activeProjId
              ? (store.memoryData.projects.find((p) => p.id === activeProjId) ?? null)
              : null;
            const hasProjects = store.memoryData.projects.length > 0;
            return (
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    if (!hasProjects) {
                      setProjectModalOpen(true);
                      return;
                    }
                    setProjectMenuOpen((v) => !v);
                    setPersonaMenuOpen(false);
                    setHeaderMenuOpen(false);
                  }}
                  title="Projects, timeline & knowledge graph"
                  aria-haspopup={hasProjects ? "listbox" : undefined}
                  aria-expanded={hasProjects ? projectMenuOpen : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    activeProj
                      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-400"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0b0f17] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-400"
                  }`}
                >
                  <FolderKanban className="h-3 w-3 shrink-0" />
                  <span className="max-w-[84px] sm:max-w-[130px] truncate">
                    {activeProj ? activeProj.name : "Projects"}
                  </span>
                  {hasProjects ? <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" /> : null}
                </button>

                {projectMenuOpen ? (
                  <div
                    role="listbox"
                    className="fixed inset-x-3 top-28 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-8 sm:w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1.5 shadow-2xl space-y-0.5 text-xs"
                  >
                    <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Link Chat to Project
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        store.setConversationProject(store.activeConversation?.id ?? null, null);
                        setProjectMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 ${
                        !activeProjId ? "text-emerald-500 font-medium" : "text-slate-400"
                      }`}
                    >
                      <span>No project</span>
                      {!activeProjId ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                    </button>
                    <div className="max-h-48 overflow-y-auto space-y-0.5">
                      {store.memoryData.projects.map((p) => {
                        const active = activeProjId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              store.setConversationProject(
                                store.activeConversation?.id ?? null,
                                p.id,
                              );
                              setProjectMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 ${
                              active
                                ? "bg-emerald-500/10 text-emerald-500 font-medium"
                                : "text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            <span className="truncate">{p.name}</span>
                            {active ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                          </button>
                        );
                      })}
                    </div>
                    <div className="my-1 border-t border-slate-200/80 dark:border-slate-800/80" />
                    <button
                      type="button"
                      onClick={() => {
                        setProjectMenuOpen(false);
                        setProjectModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-cyan-400 hover:bg-cyan-500/10 font-medium"
                    >
                      <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                      <span>Manage Workspaces &amp; Files...</span>
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })()}

          {!store.hasAnyConfiguredKey ? (
            <button
              type="button"
              onClick={() => store.setActiveSection("connections")}
              title="Configure API Keys"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-400 transition-colors"
            >
              <KeyRound className="h-3 w-3" />
              <span>API Keys</span>
            </button>
          ) : null}

          <span className="hidden sm:inline text-[11px] text-slate-400 tabular-nums">
            ~{estimatedTokens} tok
          </span>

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
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
        }}
        className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 sm:px-4 md:px-6 py-5 sm:py-6"
      >
        <div
          className={`${
            store.settings.messageWidth === "narrow"
              ? "max-w-2xl"
              : store.settings.messageWidth === "wide"
                ? "max-w-5xl"
                : "max-w-3xl"
          } mx-auto min-w-0`}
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
                              <div key={idx} className="space-y-1.5 inline-block">
                                <img
                                  src={part.dataRef}
                                  alt={part.generated ? "Generated image" : "Assistant image"}
                                  className="max-h-96 rounded-xl border border-slate-200 dark:border-slate-800 object-contain bg-slate-950 shadow-sm"
                                />
                                <div className="flex items-center gap-3 text-[11px]">
                                  <span className="text-slate-400">
                                    {part.generated ? "Generated image" : "Image"}
                                  </span>
                                  <a
                                    href={part.dataRef}
                                    download={`stdquora-image-${idx + 1}.png`}
                                    className="inline-flex items-center gap-1 text-cyan-500 hover:underline"
                                  >
                                    <Download className="h-3 w-3" />
                                    Save image
                                  </a>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {textPart ? (
                          <SafeMessageContent text={textPart} />
                        ) : imageParts.length === 0 ? (
                          <p className="text-sm text-slate-400">
                            {store.isStreaming && generatingImagePending
                              ? "Generating image..."
                              : "..."}
                          </p>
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
                            <span
                              title={msg.routingReason ?? undefined}
                              className="font-medium text-slate-500 dark:text-slate-400"
                            >
                              {usedModel?.displayName ?? msg.modelId ?? "Model"}
                            </span>
                          ) : null}

                          {msg.fallbackReason ? (
                            <span
                              title={msg.fallbackReason}
                              className="rounded-md bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 text-[10px] text-amber-500 max-w-[260px] truncate"
                            >
                              {msg.fallbackReason}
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
            <div className="mt-6 space-y-3 rounded-2xl border border-cyan-500/30 bg-white/70 dark:bg-[#101622]/90 p-3 sm:p-4 min-w-0 max-w-full overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 min-w-0">
                  <Columns2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    Side-by-Side Model Comparison ({store.arenaComparison.results.length} models)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={store.dismissArenaComparison}
                  className="text-xs text-slate-400 hover:text-slate-200 shrink-0"
                >
                  Dismiss
                </button>
              </div>

              <div
                className={`grid grid-cols-1 gap-3 min-w-0 ${
                  store.arenaComparison.results.length === 2
                    ? "md:grid-cols-2"
                    : "md:grid-cols-2 lg:grid-cols-3"
                }`}
              >
                {store.arenaComparison.results.map((res) => (
                  <div
                    key={res.modelId}
                    className="flex flex-col min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] p-3 sm:p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{res.modelName}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {res.providerId} · {res.connectionLabel}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-medium shrink-0 ${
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

                    <div className="flex-1 min-w-0 max-h-80 overflow-y-auto overflow-x-hidden break-words text-xs">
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

              {/* AI Council Synthesis Control & Output */}
              {store.arenaComparison.results.filter((r) => r.status === "done").length >= 2 ? (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                      <Scale className="h-3.5 w-3.5" />
                      <span>AI Council Evaluator</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Council evaluator model"
                        value={councilEvaluatorId || store.selectedModel.id}
                        onChange={(e) => setCouncilEvaluatorId(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-[11px]"
                      >
                        {textChatModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={store.councilSynthesis?.status === "streaming"}
                        onClick={() =>
                          void store.runCouncilSynthesis(
                            councilEvaluatorId || store.selectedModel.id,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 px-3 py-1 text-[11px] font-medium text-slate-950"
                      >
                        <Scale className="h-3 w-3" />
                        {store.councilSynthesis?.status === "streaming"
                          ? "Synthesizing..."
                          : "Synthesize verdict"}
                      </button>
                    </div>
                  </div>

                  {store.councilSynthesis ? (
                    <div className="rounded-xl border border-emerald-500/35 bg-slate-50/70 dark:bg-[#0b0f17] p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-emerald-400">
                          Council Verdict · {store.councilSynthesis.evaluatorModelName}
                        </span>
                        <span className="text-slate-400">
                          {store.councilSynthesis.status === "streaming"
                            ? "Streaming..."
                            : `${store.councilSynthesis.tokens} tok`}
                        </span>
                      </div>
                      {store.councilSynthesis.error ? (
                        <p className="text-xs text-rose-400">{store.councilSynthesis.error}</p>
                      ) : (
                        <div className="max-h-64 overflow-y-auto text-xs">
                          <SafeMessageContent text={store.councilSynthesis.text} />
                        </div>
                      )}
                      {store.councilSynthesis.status === "done" ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={store.dismissCouncilSynthesis}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1 text-[11px]"
                          >
                            Dismiss
                          </button>
                          <button
                            type="button"
                            onClick={store.acceptCouncilSynthesis}
                            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-[11px] font-medium text-slate-950"
                          >
                            Insert Council Verdict
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Bounded AI Debate Transcript */}
          {store.debateState ? (
            <div className="mt-6 space-y-3 rounded-2xl border border-emerald-500/30 bg-white/70 dark:bg-[#101622]/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-emerald-400">
                  AI Debate · Round {store.debateState.currentRound}/{store.debateState.maxRounds} (
                  {store.debateState.status})
                </div>
                <div className="flex items-center gap-2">
                  {store.debateState.status === "running" ? (
                    <button
                      type="button"
                      onClick={store.stopAiDebate}
                      className="rounded-lg bg-rose-500/15 border border-rose-500/35 px-2.5 py-1 text-[11px] text-rose-400"
                    >
                      Stop debate
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={store.acceptDebateSummary}
                        className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-2.5 py-1 text-[11px] font-medium text-slate-950"
                      >
                        Save to chat
                      </button>
                      <button
                        type="button"
                        onClick={store.dismissDebate}
                        className="text-xs text-slate-400 hover:text-slate-200"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {store.debateState.turns.map((turn, idx) => (
                  <div
                    key={`${turn.round}-${turn.modelId}-${idx}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-medium text-slate-200">
                        Round {turn.round} · {turn.modelName}
                      </span>
                      <span>
                        {turn.status === "streaming" ? "Thinking..." : `${turn.tokens} tok`}
                      </span>
                    </div>
                    {turn.error ? (
                      <p className="text-rose-400">{turn.error}</p>
                    ) : (
                      <SafeMessageContent text={turn.text || "..."} />
                    )}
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
          {attachmentError ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{attachmentError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAttachmentError(null)}
                className="text-slate-400 hover:text-slate-200"
                aria-label="Dismiss attachment warning"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : null}

          {capabilityWarning ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-[11px] text-cyan-700 dark:text-cyan-300">
              <span>{capabilityWarning}</span>
              <button
                type="button"
                onClick={() => store.setConversationMode("smart")}
                className="shrink-0 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 px-2 py-0.5 font-medium"
              >
                Switch to Smart
              </button>
            </div>
          ) : null}

          {pendingAttachments.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {pendingAttachments.map((att, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                >
                  {att.type === "image" ? (
                    <>
                      <img
                        src={att.dataRef}
                        alt={att.fileName ?? "Image"}
                        className="h-4 w-4 rounded object-cover"
                      />
                      <span className="max-w-[140px] truncate">{att.fileName ?? "Image"}</span>
                      <span className="text-[10px] text-slate-400">
                        {att.mimeType.replace("image/", "").toUpperCase()}
                        {att.sizeBytes ? ` · ${formatBytes(att.sizeBytes)}` : ""}
                      </span>
                    </>
                  ) : att.type === "document" ? (
                    <>
                      <FileText className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
                      <span className="max-w-[160px] truncate">{att.title}</span>
                      {att.sizeBytes ? (
                        <span className="text-[10px] text-slate-400">
                          {formatBytes(att.sizeBytes)}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    "File"
                  )}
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

          <div className="flex items-end gap-2">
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
              className="flex-1 min-w-0 resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none leading-relaxed"
            />
            {/* Mobile compact Send / Stop button right beside the message box */}
            <div className="sm:hidden shrink-0 pb-0.5">
              {store.isStreaming ? (
                <button
                  type="button"
                  onClick={store.stopStreaming}
                  aria-label="Stop response"
                  className="inline-flex items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-500 p-2.5 text-white transition-colors"
                >
                  <Square className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={!composerText.trim() && pendingAttachments.length === 0}
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 p-2.5 text-slate-950 transition-colors"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 sm:gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/70">
            <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 flex-1 overflow-visible">
              {/* Desktop Mode Segmented Pill: Smart | Low | Manual */}
              <div className="hidden sm:inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-0.5 text-[11px] shrink-0">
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

              {/* Mobile Mode Dropdown Pill (single compact chip on small Android screens) */}
              <div className="relative sm:hidden shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setMobileModeMenuOpen((v) => !v)}
                  aria-haspopup="listbox"
                  aria-expanded={mobileModeMenuOpen}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                >
                  <span>{COMPOSER_MODES.find((m) => m.id === activeMode)?.label ?? "Smart"}</span>
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>
                {mobileModeMenuOpen ? (
                  <div
                    role="listbox"
                    className="absolute left-0 bottom-8 z-40 w-32 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-1 shadow-2xl space-y-0.5 text-xs"
                  >
                    {COMPOSER_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          store.setConversationMode(m.id);
                          setMobileModeMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left ${
                          activeMode === m.id
                            ? "bg-emerald-500/15 text-emerald-500 font-medium"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-800/60"
                        }`}
                      >
                        <span>{m.label}</span>
                        {activeMode === m.id ? <Check className="h-3 w-3" /> : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Model selection shown ONLY in Manual mode (hidden in Smart & Low) */}
              {activeMode === "manual" ? (
                <ModelPickerPopover
                  selectedModel={store.selectedModel}
                  models={store.models}
                  connections={store.connections}
                  compactLabel={store.selectedModel.displayName}
                  onSelectModel={(modelId) => store.switchModelMidChat(modelId, true)}
                />
              ) : null}

              <button
                type="button"
                onClick={() => setImageGenMode(!imageGenMode)}
                title="Generate image"
                aria-pressed={imageGenMode}
                className={`rounded-lg p-1 sm:p-1.5 transition-colors ${
                  imageGenMode
                    ? "bg-cyan-500/15 text-cyan-500"
                    : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
                aria-label="Generate image"
              >
                <Wand2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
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
                className="rounded-lg p-1 sm:p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                aria-label="Attach image"
              >
                <ImagePlus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>

              <input
                ref={docInputRef}
                type="file"
                accept={ALLOWED_DOCUMENT_EXTENSIONS.join(",")}
                onChange={(e) => void handleDocFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                title="Attach document or code file (or drag & drop)"
                className="rounded-lg p-1 sm:p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                aria-label="Attach document"
              >
                <Paperclip className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>

              <button
                type="button"
                onClick={() => setPromptLibraryOpen(true)}
                title="Prompt Library"
                aria-label="Prompt Library"
                className="rounded-lg p-1 sm:p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                <BookMarked className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setWorkflowInitialTab("workflow");
                  setWorkflowModalOpen(true);
                }}
                title="Workflows, Research & Code Diff"
                aria-label="Workflows and Research"
                className="rounded-lg p-1 sm:p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                <Workflow className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>

              {store.settings.memoryEnabled !== false ? (
                <button
                  type="button"
                  onClick={() => setContextPreviewOpen(!contextPreviewOpen)}
                  title="Smart Context Preview"
                  aria-pressed={contextPreviewOpen}
                  className={`rounded-lg p-1 sm:p-1.5 transition-colors ${
                    contextPreviewOpen
                      ? "bg-cyan-500/15 text-cyan-400"
                      : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                  aria-label="Smart Context Preview"
                >
                  <Brain className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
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
                  title="Compare or Debate Models (Arena Mode)"
                  aria-pressed={store.arenaModeEnabled}
                  className={`inline-flex items-center gap-1 rounded-lg p-1 sm:px-2 sm:py-1 text-[11px] font-medium transition-colors ${
                    store.arenaModeEnabled
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/35"
                      : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {arenaSubMode === "debate" && store.arenaModeEnabled ? "Debate" : "Compare"}
                    {store.arenaModeEnabled ? ` (${store.arenaSelectedModelIds.length})` : ""}
                  </span>
                </button>

                {store.arenaModeEnabled && arenaPickerOpen ? (
                  <div className="fixed inset-x-3 bottom-24 z-50 sm:absolute sm:inset-x-auto sm:left-0 sm:bottom-8 sm:w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] p-3 shadow-2xl space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">
                        {arenaSubMode === "debate"
                          ? "Pick 2 models to debate"
                          : "Pick 2–4 models to compare"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setArenaPickerOpen(false)}
                        className="text-[11px] text-slate-400"
                      >
                        Done
                      </button>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setArenaSubMode("compare")}
                        className={`flex-1 rounded-md py-1 font-medium ${
                          arenaSubMode === "compare"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "text-slate-400"
                        }`}
                      >
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setArenaSubMode("debate");
                          if (store.arenaSelectedModelIds.length > 2) {
                            store.setArenaSelectedModelIds((prev) => prev.slice(0, 2));
                          }
                        }}
                        className={`flex-1 rounded-md py-1 font-medium ${
                          arenaSubMode === "debate"
                            ? "bg-cyan-500/15 text-cyan-400"
                            : "text-slate-400"
                        }`}
                      >
                        Debate
                      </button>
                    </div>
                    {arenaSubMode === "debate" ? (
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Max rounds (bounded)</span>
                        <div className="flex gap-1">
                          {([2, 3] as const).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setDebateRounds(r)}
                              className={`rounded px-2 py-0.5 border ${
                                debateRounds === r
                                  ? "border-cyan-500/40 text-cyan-400"
                                  : "border-slate-700"
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {store.settings.memoryEnabled !== false ? (
                      <p className="text-[10px] text-slate-400 leading-snug">
                        Active memory &amp; context policy applies to each compared model.
                      </p>
                    ) : null}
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

            <div className="hidden sm:flex items-center gap-2 shrink-0">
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

      <PromptLibraryModal
        open={promptLibraryOpen}
        onClose={() => setPromptLibraryOpen(false)}
        store={store}
        onInsertPrompt={(text) => {
          const next = composerText.trim() ? `${composerText}\n\n${text}` : text;
          setComposerText(next);
          saveDraft(draftKey, next);
        }}
      />

      <WorkflowModal
        key={workflowInitialTab}
        open={workflowModalOpen}
        onClose={() => setWorkflowModalOpen(false)}
        store={store}
        initialTab={workflowInitialTab}
        onInsertResult={(text) => {
          const next = composerText.trim() ? `${composerText}\n\n${text}` : text;
          setComposerText(next);
          saveDraft(draftKey, next);
        }}
      />
    </div>
  );
}
