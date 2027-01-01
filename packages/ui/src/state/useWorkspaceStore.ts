import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  assembleProviderContext,
  BUILT_IN_PERSONAS,
  buildIncrementalConversationSummary,
  buildRoutePlan,
  chunkDocumentText,
  classifyTask,
  computeKeyFingerprint,
  containsSecretOrCredential,
  createRetrievalLogEntry,
  executeRoutedStream,
  exportEncryptedKeys,
  extractCandidateMemories,
  extractTextLocallyFromBytes,
  hybridSemanticScore,
  importEncryptedKeys,
  parseKeyImportFile,
  reconcileMemoryRecord,
  reorderConnectionPriority,
  sanitizeMemoryText,
  selectEligibleConnections,
  validateDocumentFile,
  validateModelCompatibility,
  type AssembledContextPackage,
  type KeyImportPreviewResult,
  type ParsedImportKeyItem,
} from "@std-quora/core";
import {
  createDefaultAdapters,
  GeminiAdapter,
  getProviderMetadata,
  type ProviderErrorCategory,
  type ValidationResult,
} from "@std-quora/providers";
import {
  maskApiKey,
  type AiMode,
  type ConnectionStatus,
  type Conversation,
  type LocalAllowanceLimit,
  type MemoryCategory,
  type MemoryConfidence,
  type MemoryScope,
  type MemoryVersion,
  type ModelInfo,
  type NeutralMessage,
  type NeutralMessagePart,
  type PersonaPreset,
  type ProjectFileReference,
  type ProjectTimelineEvent,
  type ProjectTimelineEventType,
  type ProjectWorkspace,
  type PromptTemplate,
  type ProviderConnection,
  type ProviderReportedQuota,
  type UsageEvent,
  type UserProfile,
  type UserSettings,
} from "@std-quora/shared";
import {
  InMemoryCredentialVault,
  InMemoryWorkspaceStore,
  type CredentialVault,
  type ElectronDesktopStoreBridge,
  type MemoryWorkspaceData,
  type WorkspaceStore as PersistedWorkspaceStore,
} from "@std-quora/storage";
import { EMBEDDED_ENCRYPTED_VAULT_JSON } from "../config/embeddedVault.ts";
import {
  MOCK_MODELS,
  MOCK_PROVIDERS,
  type MockDocumentItem,
  type NavSection,
} from "../mock/mockData.ts";
import type { ExportChatFormat } from "../utils/exportChats.ts";

export interface CompatibilityPromptState {
  open: boolean;
  targetModel: ModelInfo | null;
  warnings: string[];
  actionLabel: string;
}

export interface WorkspaceStoreOptions {
  vault?: CredentialVault;
  workspaceStore?: PersistedWorkspaceStore;
  geminiAdapter?: GeminiAdapter;
}

export interface BenchmarkRunResult {
  modelId: string;
  modelDisplayName: string;
  providerId: string;
  providerModelId: string;
  connectionLabel: string | null;
  status: "success" | "error";
  ttftMs: number | null;
  totalMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  outputPreview: string;
  errorMessage?: string;
}

export interface BenchmarkSession {
  id: string;
  createdAt: string;
  prompt: string;
  results: BenchmarkRunResult[];
}

export interface CouncilSynthesisState {
  status: "streaming" | "done" | "error";
  evaluatorModelId: string;
  evaluatorModelName: string;
  connectionLabel: string;
  text: string;
  tokens: number;
  error?: string;
}

export interface DebateTurn {
  round: number;
  speakerIndex: number;
  modelId: string;
  modelName: string;
  providerId: string;
  connectionLabel: string;
  text: string;
  status: "streaming" | "done" | "error";
  tokens: number;
  error?: string;
}

export interface DebateState {
  topic: string;
  conversationId: string;
  maxRounds: number;
  currentRound: number;
  status: "running" | "done" | "stopped" | "error";
  turns: DebateTurn[];
}

const PROMPTS_STORAGE_KEY = "stdquora.prompts.v1";

function createStarterPromptTemplates(): PromptTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: "prompt-code-review",
      title: "Code Review Checklist",
      description: "Focused audit for correctness, edge cases, and maintainability.",
      tags: ["code", "review"],
      content:
        "Review the following {{language}} code focusing on {{focus}}:\n\n```{{language}}\n{{code}}\n```\n\nList concrete bugs, edge cases, and minimal targeted fixes.",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "prompt-spec-brief",
      title: "Technical Spec Brief",
      description: "Turn a feature idea into architecture, risks, and verification steps.",
      tags: ["planning", "architecture"],
      content:
        "Design a concise implementation plan for {{feature}}.\nConstraints: {{constraints}}\n\nInclude data model, failure modes, and verification checks.",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function loadInitialPromptTemplates(): PromptTemplate[] {
  try {
    const raw = localStorage.getItem(PROMPTS_STORAGE_KEY);
    if (raw === null) return createStarterPromptTemplates();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PromptTemplate[]) : [];
  } catch {
    return [];
  }
}

function computeDeterministicHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export interface BackupPreviewSummary {
  valid: boolean;
  error?: string;
  version: number;
  createdAt: string;
  conversationCount: number;
  messageCount: number;
  connectionCount: number;
  usageEventCount: number;
  hasSettings: boolean;
  hasUsageHistory: boolean;
  includesEncryptedCredentials: boolean;
  duplicateConversationCount: number;
  duplicateConnectionCount: number;
  rawPayload?: Record<string, unknown>;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  language: "en",
  startupSection: "chat",
  restorePreviousSession: true,
  confirmBeforeDelete: true,
  spellcheck: true,
  theme: "dark",
  accentColor: "emerald",
  fontSize: "md",
  density: "comfortable",
  messageWidth: "standard",
  reducedMotion: false,
  sidebarWidth: 256,
  enterToSend: true,
  autoScroll: true,
  showTimestamps: false,
  showModelInfo: true,
  defaultMode: "smart",
  defaultModelId: null,
  streamResponses: true,
  autoTitleConversations: true,
  smartRoutingEnabled: true,
  qualityPriority: "balanced",
  allowManualFallback: false,
  automaticFailover: true,
  preferredProviders: [],
  providerPriority: {},
  maxRetries: 2,
  requestTimeoutMs: 60000,
  excludedModelIds: [],
  excludedConnectionIds: [],
  autoRefreshUsage: false,
  usageRefreshIntervalSec: 300,
  usageRetentionDays: 90,
  trackTokens: true,
  trackRequests: true,
  lowQuotaWarningPct: 20,
  notifyOnQuotaExhaustion: true,
  notifyOnConnectionFailure: true,
  memoryEnabled: true,
  autoMemoryExtraction: true,
  projectMemoryEnabled: true,
  autoSummarizationEnabled: true,
  memoryContextBudgetTokens: 1800,
  showMemoryUsageBadge: true,
  confirmMemoryContextPreview: false,
};

const MS_PER_DAY = 86_400_000;

export function getChatRemainingLabel(conv: Conversation): string {
  if (conv.pinned || conv.retentionDays === null || conv.retentionDays === undefined) {
    return "Forever";
  }
  const expiresAt = Date.parse(conv.updatedAt) + conv.retentionDays * MS_PER_DAY;
  const remainingMs = Math.max(0, expiresAt - Date.now());
  const remainingHours = Math.ceil(remainingMs / 3_600_000);
  if (remainingHours >= 24) {
    return `${Math.ceil(remainingHours / 24)}d`;
  }
  return `${Math.max(1, remainingHours)}h`;
}

export function isConversationExpired(conv: Conversation, nowMs = Date.now()): boolean {
  if (conv.pinned || conv.retentionDays === null) return false;
  const days = conv.retentionDays ?? 3;
  return nowMs - Date.parse(conv.updatedAt) > days * MS_PER_DAY;
}

export function estimateConversationTokens(messages: readonly NeutralMessage[]): number {
  let chars = 0;
  for (const msg of messages) {
    for (const part of msg.parts) {
      if (part.type === "text") chars += part.text.length;
      else if (part.type === "document") chars += part.extractedText.length;
      else chars += 850;
    }
  }
  return Math.max(1, Math.ceil(chars / 4));
}

export function buildUsageCsv(events: readonly UsageEvent[]): string {
  const header = [
    "id",
    "timestamp",
    "providerId",
    "modelId",
    "connectionId",
    "promptTokens",
    "completionTokens",
    "totalTokens",
    "tokenSource",
    "requestCount",
    "latencyMs",
    "status",
  ].join(",");

  const rows = events.map((evt) =>
    [
      evt.id,
      evt.timestamp,
      evt.providerId,
      evt.modelId,
      evt.connectionId,
      evt.promptTokens ?? "",
      evt.completionTokens ?? "",
      evt.totalTokens ?? "",
      evt.tokenSource,
      evt.requestCount,
      evt.latencyMs,
      evt.status,
    ].join(","),
  );

  return [header, ...rows].join("\n");
}

function mapErrorCategoryToStatus(category?: ProviderErrorCategory): ConnectionStatus {
  if (category === "invalid-key") return "invalid-key";
  if (category === "auth-failed") return "auth-failed";
  if (category === "rate-limit") return "rate-limited";
  if (category === "quota-exhausted") return "quota-exhausted";
  if (category === "provider-outage") return "temporarily-unavailable";
  if (category === "network-timeout") return "network-error";
  return "unknown";
}

function getDesktopBridge(): ElectronDesktopStoreBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { stdQuoraDesktop?: ElectronDesktopStoreBridge }).stdQuoraDesktop;
}

const SETTINGS_LS_KEY = "stdquora.settings.v1";
const PROFILE_LS_KEY = "stdquora.profile.v1";

export function useWorkspaceStore(options?: WorkspaceStoreOptions) {
  const vault = useMemo(() => options?.vault ?? new InMemoryCredentialVault(), [options?.vault]);
  const persistedStore = useMemo<PersistedWorkspaceStore>(
    () => options?.workspaceStore ?? new InMemoryWorkspaceStore(),
    [options?.workspaceStore],
  );
  const adapters = useMemo(() => {
    const map = createDefaultAdapters();
    if (options?.geminiAdapter) {
      map.set("google-gemini", options.geminiAdapter);
    }
    return map;
  }, [options?.geminiAdapter]);

  const geminiAdapter = useMemo(
    () => (adapters.get("google-gemini") as GeminiAdapter | undefined) ?? new GeminiAdapter(),
    [adapters],
  );

  const [activeSection, setActiveSection] = useState<NavSection>("chat");
  const [settings, setSettingsState] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>("");
  const [messages, setMessages] = useState<NeutralMessage[]>([]);
  const [connections, setConnections] = useState<ProviderConnection[]>([]);
  const connectionsRef = useRef<ProviderConnection[]>([]);
  connectionsRef.current = connections;

  const persistConnectionsList = useCallback(
    async (nextList: ProviderConnection[]) => {
      connectionsRef.current = nextList;
      if (persistedStore.replaceConnections) {
        await persistedStore.replaceConnections(nextList);
        return;
      }
      const existing = await persistedStore.listConnections();
      const nextIds = new Set(nextList.map((c) => c.id));
      for (const old of existing) {
        if (!nextIds.has(old.id)) {
          await persistedStore.deleteConnection(old.id);
        }
      }
      for (const item of nextList) {
        await persistedStore.saveConnection(item);
      }
    },
    [persistedStore],
  );
  const [usageEvents, setUsageEvents] = useState<UsageEvent[]>([]);
  const [localLimits, setLocalLimits] = useState<LocalAllowanceLimit[]>([]);
  const [documents, setDocuments] = useState<MockDocumentItem[]>([]);
  const [pendingProjectId, setPendingProjectId] = useState<string | null>(null);
  const [arenaModeEnabled, setArenaModeEnabled] = useState(false);
  const [arenaSelectedModelIds, setArenaSelectedModelIds] = useState<string[]>(() =>
    MOCK_MODELS.filter((m) => !m.imageGeneration)
      .slice(0, 2)
      .map((m) => m.id),
  );
  const [arenaComparison, setArenaComparison] = useState<{
    prompt: string;
    conversationId: string;
    results: Array<{
      modelId: string;
      modelName: string;
      providerId: string;
      connectionLabel: string;
      text: string;
      status: "streaming" | "done" | "error";
      error?: string;
      tokens?: number;
    }>;
  } | null>(null);
  const [councilSynthesis, setCouncilSynthesis] = useState<CouncilSynthesisState | null>(null);
  const [debateState, setDebateState] = useState<DebateState | null>(null);
  const debateAbortRef = useRef<AbortController | null>(null);
  const [promptLibrary, setPromptLibrary] = useState<PromptTemplate[]>(loadInitialPromptTemplates);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkSessions, setBenchmarkSessions] = useState<BenchmarkSession[]>(() => {
    try {
      const raw = localStorage.getItem("stdquora.benchmarks.v1");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as BenchmarkSession[]) : [];
    } catch {
      return [];
    }
  });
  const [memoryData, setMemoryData] = useState<MemoryWorkspaceData>({
    projects: [],
    memories: [],
    memoryVersions: [],
    summaries: [],
    timelineEvents: [],
    fileReferences: [],
    retrievalLogs: [],
  });
  const memoryDataRef = useRef<MemoryWorkspaceData>(memoryData);
  memoryDataRef.current = memoryData;

  const persistMemoryData = useCallback(
    (updater: MemoryWorkspaceData | ((prev: MemoryWorkspaceData) => MemoryWorkspaceData)) => {
      const next = typeof updater === "function" ? updater(memoryDataRef.current) : updater;
      memoryDataRef.current = next;
      setMemoryData(next);
      if (persistedStore.saveMemoryWorkspace) {
        void persistedStore.saveMemoryWorkspace(next);
      }
    },
    [persistedStore],
  );
  const [models, setModels] = useState<ModelInfo[]>(MOCK_MODELS);
  const [preferredModelId, setPreferredModelId] = useState<string>(
    MOCK_MODELS[0]?.id ?? "gemini-3.5-flash-lite",
  );

  const [isStreaming, setIsStreaming] = useState(false);
  const [healthRefreshing, setHealthRefreshing] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [compatPrompt, setCompatPrompt] = useState<CompatibilityPromptState>({
    open: false,
    targetModel: null,
    warnings: [],
    actionLabel: "",
  });

  const notify = useCallback((message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 3400);
  }, []);

  const persistSettings = useCallback(
    (next: UserSettings) => {
      if (persistedStore.saveSettings) {
        void persistedStore.saveSettings(next);
      } else if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
      }
    },
    [persistedStore],
  );

  const updateSettings = useCallback(
    (partial: Partial<UserSettings>, persist = true) => {
      setSettingsState((prev) => {
        const next: UserSettings = { ...prev, ...partial };
        if (persist) persistSettings(next);
        return next;
      });
    },
    [persistSettings],
  );

  const resetPreferences = useCallback(() => {
    const next = { ...DEFAULT_USER_SETTINGS };
    setSettingsState(next);
    persistSettings(next);
    notify("Preferences reset (keys and chats preserved)");
  }, [notify, persistSettings]);

  const setTheme = useCallback(
    (next: "dark" | "light" | "system") => updateSettings({ theme: next }),
    [updateSettings],
  );
  const setReducedMotion = useCallback(
    (next: boolean) => updateSettings({ reducedMotion: next }),
    [updateSettings],
  );
  const setSidebarWidth = useCallback(
    (width: number, persist = false) => {
      const clamped = Math.max(196, Math.min(380, Math.round(width)));
      updateSettings({ sidebarWidth: clamped }, persist);
    },
    [updateSettings],
  );
  const setQualityPriority = useCallback(
    (next: "balanced" | "quality" | "speed") => updateSettings({ qualityPriority: next }),
    [updateSettings],
  );
  const setDefaultMode = useCallback(
    (next: AiMode) => updateSettings({ defaultMode: next }),
    [updateSettings],
  );
  const setAllowManualFallback = useCallback(
    (next: boolean) => updateSettings({ allowManualFallback: next }),
    [updateSettings],
  );

  const persistProfile = useCallback(
    async (next: UserProfile) => {
      setProfileState(next);
      if (persistedStore.saveProfile) {
        await persistedStore.saveProfile(next);
      } else if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(PROFILE_LS_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
      }
    },
    [persistedStore],
  );

  // Hydrate persisted state on mount without deleting existing user data
  useEffect(() => {
    let active = true;
    void (async () => {
      const [
        savedConnections,
        savedUsage,
        savedConvs,
        savedLimits,
        savedSettings,
        savedProfile,
        savedMemory,
      ] = await Promise.all([
        persistedStore.listConnections(),
        persistedStore.listUsageEvents(),
        persistedStore.listConversations(),
        persistedStore.listLocalAllowanceLimits(),
        persistedStore.loadSettings ? persistedStore.loadSettings() : Promise.resolve(null),
        persistedStore.loadProfile ? persistedStore.loadProfile() : Promise.resolve(null),
        persistedStore.loadMemoryWorkspace
          ? persistedStore.loadMemoryWorkspace()
          : Promise.resolve(null),
      ]);
      if (!active) return;

      let loadedSettings = savedSettings;
      if (!loadedSettings && typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(SETTINGS_LS_KEY);
          if (raw) loadedSettings = JSON.parse(raw) as UserSettings;
        } catch {
          loadedSettings = null;
        }
      }
      if (loadedSettings) {
        const merged: UserSettings = {
          ...DEFAULT_USER_SETTINGS,
          ...loadedSettings,
          defaultMode:
            loadedSettings.defaultMode === "auto"
              ? "smart"
              : (loadedSettings.defaultMode ?? "smart"),
          sidebarWidth:
            typeof loadedSettings.sidebarWidth === "number"
              ? Math.max(196, Math.min(380, loadedSettings.sidebarWidth))
              : 256,
        };
        setSettingsState(merged);
        if (merged.startupSection && merged.startupSection !== "chat") {
          setActiveSection(merged.startupSection);
        }
        if (merged.defaultModelId) {
          setPreferredModelId(merged.defaultModelId);
        }
      }

      let loadedProfile = savedProfile;
      if (!loadedProfile && typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(PROFILE_LS_KEY);
          if (raw) loadedProfile = JSON.parse(raw) as UserProfile;
        } catch {
          loadedProfile = null;
        }
      }
      setProfileState(loadedProfile);
      setProfileLoaded(true);

      const nowMs = Date.now();
      const keptConvs: Conversation[] = [];
      for (const conv of savedConvs) {
        const normalizedConv: Conversation = {
          ...conv,
          retentionDays: conv.retentionDays === undefined ? 3 : conv.retentionDays,
        };
        if (isConversationExpired(normalizedConv, nowMs)) {
          void persistedStore.deleteConversation(conv.id);
        } else {
          keptConvs.push(normalizedConv);
        }
      }

      // Normalize status when disabled or when a key-requiring connection has no vault secret
      const normalizedConns: ProviderConnection[] = [];
      for (const c of savedConnections) {
        if (!c.enabled && c.status !== "disabled") {
          normalizedConns.push({ ...c, status: "disabled" });
          continue;
        }
        if (vault.kind !== "memory" && (getProviderMetadata(c.providerId)?.requiresKey ?? true)) {
          const sec = await vault.getSecret(c.secureCredentialReference);
          if (!sec || !sec.trim()) {
            normalizedConns.push({
              ...c,
              status: "invalid-key",
              lastErrorCategory: "Missing credential in vault — delete or reconnect key",
              lastResponseClassification: "missing-credential",
            });
            continue;
          }
        }
        normalizedConns.push(c);
      }
      if (!active) return;

      connectionsRef.current = normalizedConns;
      setConnections(normalizedConns);
      setUsageEvents(savedUsage);
      setLocalLimits(savedLimits);
      setConversations(keptConvs);
      if (savedMemory) {
        memoryDataRef.current = savedMemory;
        setMemoryData(savedMemory);
      }

      const shouldRestoreSession = loadedSettings?.restorePreviousSession ?? true;
      if (keptConvs.length > 0 && shouldRestoreSession) {
        setActiveConversationId(keptConvs[0]!.id);
        const convMsgs = await Promise.all(keptConvs.map((c) => persistedStore.listMessages(c.id)));
        if (active) {
          setMessages(convMsgs.flat());
        }
      } else if (keptConvs.length > 0) {
        const convMsgs = await Promise.all(keptConvs.map((c) => persistedStore.listMessages(c.id)));
        if (active) setMessages(convMsgs.flat());
      }
    })();
    return () => {
      active = false;
    };
  }, [persistedStore, vault]);

  // Periodic background expiration check every 60 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      const nowMs = Date.now();
      setConversations((prev) => {
        const expiredIds = prev.filter((c) => isConversationExpired(c, nowMs)).map((c) => c.id);
        if (expiredIds.length === 0) return prev;
        const expiredSet = new Set(expiredIds);
        for (const id of expiredIds) {
          void persistedStore.deleteConversation(id);
        }
        setMessages((msgs) => msgs.filter((m) => !expiredSet.has(m.conversationId)));
        return prev.filter((c) => !expiredSet.has(c.id));
      });
    }, 60_000);
    return () => clearInterval(timer);
  }, [persistedStore, vault]);

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;

  const activeMessages = activeConversation
    ? messages.filter((m) => m.conversationId === activeConversation.id)
    : [];

  const selectedModel =
    models.find(
      (m) =>
        m.id ===
        (activeConversation?.selectedModelId ?? settings.defaultModelId ?? preferredModelId),
    ) ?? models[0]!;

  const findLiveProviderSecret = useCallback(
    async (
      providerId: string,
    ): Promise<{
      connection: ProviderConnection;
      secret: string;
    } | null> => {
      const meta = getProviderMetadata(providerId);
      const requiresKey = meta?.requiresKey ?? true;
      const excluded = new Set(settings.excludedConnectionIds ?? []);
      const candidates = selectEligibleConnections(connections, providerId, excluded);
      for (const candidate of candidates) {
        const secret = await vault.getSecret(candidate.secureCredentialReference);
        if (!requiresKey) {
          return { connection: candidate, secret: secret ?? "" };
        }
        if (secret && secret.trim()) {
          return { connection: candidate, secret };
        }
      }
      return null;
    },
    [connections, settings.excludedConnectionIds, vault],
  );

  const hasAnyConfiguredKey = connections.some(
    (c) => c.enabled && c.status !== "invalid-key" && c.status !== "auth-failed",
  );

  const applyConnectionTelemetryUpdate = useCallback(
    (connId: string, patch: Partial<ProviderConnection>) => {
      const nextList = connectionsRef.current.map((c) =>
        c.id === connId ? { ...c, ...patch } : c,
      );
      connectionsRef.current = nextList;
      setConnections(nextList);
      void persistConnectionsList(nextList);
    },
    [persistConnectionsList],
  );

  const runLiveOrSetupPrompt = useCallback(
    async (
      conv: Conversation,
      targetModel: ModelInfo,
      historyForPrompt: NeutralMessage[],
      assistantId: string,
      replaceExistingId?: string,
      forceImageGeneration = false,
      disabledContextIds?: ReadonlySet<string>,
    ): Promise<void> => {
      const effectiveMode: AiMode = replaceExistingId ? "manual" : conv.mode;
      const classification = classifyTask(historyForPrompt);

      // Assemble provider-independent context before routing so every model sees unified memory
      const lastUserMsg = [...historyForPrompt].reverse().find((m) => m.role === "user");
      const userPromptText =
        lastUserMsg?.parts
          .filter((p) => p.type === "text")
          .map((p) => p.text)
          .join(" ") ?? "";
      const activeProject = conv.projectId
        ? (memoryDataRef.current.projects.find((p) => p.id === conv.projectId) ?? null)
        : null;
      const activeSummary =
        memoryDataRef.current.summaries.find((s) => s.conversationId === conv.id) ?? null;

      // Index any document parts attached to the user prompt as project/conversation file references
      if (lastUserMsg) {
        const docParts = lastUserMsg.parts.filter((p) => p.type === "document");
        if (docParts.length > 0) {
          const nowIso = new Date().toISOString();
          const newRefs: ProjectFileReference[] = [];
          for (const dp of docParts) {
            const exists = memoryDataRef.current.fileReferences.some(
              (f) => f.fileName === dp.title && f.projectId === (conv.projectId ?? null),
            );
            if (!exists) {
              newRefs.push({
                id: `fref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                projectId: conv.projectId ?? null,
                conversationId: conv.id,
                fileName: dp.title,
                filePath: null,
                mimeType: "text/plain",
                sizeBytes: dp.extractedText.length,
                contentHash: `${dp.title}:${dp.extractedText.length}`,
                summary: sanitizeMemoryText(dp.extractedText).slice(0, 320),
                excerpt: sanitizeMemoryText(dp.extractedText).slice(0, 1200),
                indexedAt: nowIso,
              });
            }
          }
          if (newRefs.length > 0) {
            persistMemoryData((prev) => ({
              ...prev,
              fileReferences: [...newRefs, ...prev.fileReferences],
            }));
          }
        }
      }

      const allPersonaList = [...BUILT_IN_PERSONAS, ...(settings.customPersonas ?? [])];
      const activePers =
        allPersonaList.find(
          (p) => p.id === (conv.personaId ?? settings.activePersonaId ?? "default"),
        ) ?? null;

      const buildContextFor = (candidateModel: ModelInfo): AssembledContextPackage =>
        assembleProviderContext({
          prompt: userPromptText,
          conversation: conv,
          history: historyForPrompt,
          targetModel: candidateModel,
          project: activeProject,
          memories: memoryDataRef.current.memories,
          files: memoryDataRef.current.fileReferences,
          summary: activeSummary,
          settings,
          personaPrompt: activePers?.systemPrompt || null,
          disabledContextIds,
        });

      const primaryContextPkg = buildContextFor(targetModel);
      const isImageGenIntent =
        forceImageGeneration ||
        (classification.category === "image-generation" &&
          !replaceExistingId &&
          effectiveMode !== "manual") ||
        (effectiveMode === "manual" && targetModel.imageGeneration);

      // Handle image generation natively inside normal chat
      if (isImageGenIntent) {
        const imgModels = models.filter((m) => m.imageGeneration);
        const orderedImgModels = targetModel.imageGeneration
          ? [targetModel, ...imgModels.filter((m) => m.id !== targetModel.id)]
          : imgModels;

        const latestPromptText =
          [...historyForPrompt]
            .reverse()
            .find((m) => m.role === "user")
            ?.parts.filter((p) => p.type === "text")
            .map((p) => p.text)
            .join(" ")
            .replace(/^\/image\s*/i, "")
            .trim() || "Minimalist visual artwork";

        const primaryImgModel = orderedImgModels[0];
        const liveImgCred = primaryImgModel
          ? await findLiveProviderSecret(primaryImgModel.providerId)
          : null;

        if (!primaryImgModel || !liveImgCred || primaryImgModel.providerId !== "google-gemini") {
          const unavailableMsg: NeutralMessage = {
            id: assistantId,
            conversationId: conv.id,
            role: "assistant",
            parts: [
              {
                type: "text",
                text: "Image generation requires an enabled Google Gemini API key configured in **API Keys**.",
              },
            ],
            createdAt: new Date().toISOString(),
            providerId: primaryImgModel?.providerId ?? "google-gemini",
            modelId: primaryImgModel?.id ?? "gemini-2.5-flash-image",
            connectionLabel: "Unavailable",
          };
          setMessages((prev) => [...prev, unavailableMsg]);
          void persistedStore.saveMessage(unavailableMsg);
          return;
        }

        const placeholder: NeutralMessage = {
          id: assistantId,
          conversationId: conv.id,
          role: "assistant",
          parts: [{ type: "text", text: "Generating image..." }],
          createdAt: new Date().toISOString(),
          providerId: primaryImgModel.providerId,
          modelId: primaryImgModel.id,
          connectionLabel: liveImgCred.connection.label,
        };
        setMessages((prev) => [...prev, placeholder]);
        setIsStreaming(true);

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const startedAt = Date.now();
        let lastImgError: string | null = null;
        let usedImgModel = primaryImgModel;

        try {
          for (const candidateModel of orderedImgModels) {
            usedImgModel = candidateModel;
            try {
              const res = await geminiAdapter.generateImage(
                {
                  modelId: candidateModel.providerModelId,
                  prompt: latestPromptText,
                  signal: controller.signal,
                },
                liveImgCred.secret,
              );
              const parts: NeutralMessagePart[] = [
                {
                  type: "image",
                  attachmentId: `gen-${Date.now()}`,
                  mimeType: res.mimeType,
                  dataRef: `data:${res.mimeType};base64,${res.base64Data}`,
                  generated: true,
                },
              ];
              if (res.caption) {
                parts.push({ type: "text", text: res.caption });
              }
              const completedMsg: NeutralMessage = {
                ...placeholder,
                modelId: candidateModel.id,
                parts,
              };
              setMessages((prev) => prev.map((m) => (m.id === assistantId ? completedMsg : m)));
              void persistedStore.saveMessage(completedMsg);

              applyConnectionTelemetryUpdate(liveImgCred.connection.id, {
                status: "healthy",
                lastSuccessfulRequestAt: new Date().toISOString(),
                lastErrorCategory: null,
                lastResponseClassification: "ok",
              });

              const usageEvt: UsageEvent = {
                id: `evt-${Date.now()}`,
                timestamp: new Date().toISOString(),
                connectionId: liveImgCred.connection.id,
                providerId: candidateModel.providerId,
                modelId: candidateModel.id,
                promptTokens: res.promptTokens ?? null,
                completionTokens: res.completionTokens ?? null,
                totalTokens: res.totalTokens ?? null,
                tokenSource: res.totalTokens !== undefined ? "provider-reported" : "estimated",
                requestCount: 1,
                latencyMs: Date.now() - startedAt,
                status: "success",
              };
              if (settings.trackTokens !== false && settings.trackRequests !== false) {
                setUsageEvents((prev) => [usageEvt, ...prev]);
                void persistedStore.recordUsageEvent(usageEvt);
              }
              lastImgError = null;
              break;
            } catch (err) {
              const msgText = err instanceof Error ? err.message : "Image generation failed.";
              lastImgError = msgText;
              const statusCode = (err as { statusCode?: number }).statusCode;
              // Retry alternate image model only if 404/invalid-request (model unavailable on endpoint)
              if (statusCode === 404 || statusCode === 400) {
                continue;
              }
              const cat = (err as { category?: ProviderErrorCategory }).category;
              applyConnectionTelemetryUpdate(liveImgCred.connection.id, {
                status: mapErrorCategoryToStatus(cat),
                lastFailedRequestAt: new Date().toISOString(),
                lastErrorCategory: msgText,
                lastResponseClassification: cat ?? "error",
              });
              break;
            }
          }

          if (lastImgError) {
            const errMsg: NeutralMessage = {
              ...placeholder,
              modelId: usedImgModel.id,
              parts: [
                {
                  type: "text",
                  text: `Image generation failed (${usedImgModel.displayName}): ${lastImgError}\n\nNote: Gemini image models require billing/image-tier quota enabled on the selected Google Cloud / AI Studio project.`,
                },
              ],
            };
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? errMsg : m)));
            void persistedStore.saveMessage(errMsg);
          }
        } finally {
          setIsStreaming(false);
          abortControllerRef.current = null;
        }
        return;
      }

      const previewPlan = buildRoutePlan({
        mode: effectiveMode,
        messages: historyForPrompt,
        models,
        connections,
        manualModelId: targetModel.id,
        allowManualFallback: replaceExistingId ? false : settings.allowManualFallback,
        qualityPriority: settings.qualityPriority,
        availableProviderIds: new Set(adapters.keys()),
        smartRoutingEnabled: settings.smartRoutingEnabled ?? true,
        automaticFailover: settings.automaticFailover ?? true,
        preferredProviders: settings.preferredProviders ?? [],
        providerPriority: settings.providerPriority ?? {},
        excludedModelIds: settings.excludedModelIds ?? [],
        excludedConnectionIds: settings.excludedConnectionIds ?? [],
      });

      const plannedCandidate = previewPlan.candidates[0];
      const primaryModel = plannedCandidate?.model ?? targetModel;

      let canRunLive = false;
      if (plannedCandidate) {
        const meta = getProviderMetadata(plannedCandidate.model.providerId);
        const secret = await vault.getSecret(plannedCandidate.connection.secureCredentialReference);
        canRunLive = !(meta?.requiresKey ?? true) || Boolean(secret && secret.trim());
      }

      if (!canRunLive || !plannedCandidate) {
        const fallbackSetupModel =
          effectiveMode === "manual"
            ? targetModel
            : (models.find(
                (m) =>
                  !m.imageGeneration &&
                  (effectiveMode === "low"
                    ? m.providerModelId.includes("lite") || m.providerModelId.includes("8b")
                    : true),
              ) ?? targetModel);

        const providerName =
          MOCK_PROVIDERS.find((p) => p.id === fallbackSetupModel.providerId)?.displayName ??
          fallbackSetupModel.providerId;

        const setupMsg: NeutralMessage = {
          id: assistantId,
          conversationId: conv.id,
          role: "assistant",
          parts: [
            {
              type: "text",
              text:
                previewPlan.blockedReason ??
                `No active API key configured for **${providerName}**. Open **API Keys** to add or restore a connection.`,
            },
          ],
          createdAt: new Date().toISOString(),
          providerId: fallbackSetupModel.providerId,
          modelId: fallbackSetupModel.id,
          connectionLabel: "Unconfigured",
          fallbackReason: replaceExistingId
            ? `Regenerated (${fallbackSetupModel.displayName})`
            : null,
          regeneratedFromMessageId: replaceExistingId,
        };

        setMessages((prev) =>
          replaceExistingId
            ? prev.map((m) => (m.id === replaceExistingId ? setupMsg : m))
            : [...prev, setupMsg],
        );
        void persistedStore.saveMessage(setupMsg);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), settings.requestTimeoutMs ?? 60000);
      const startedAt = Date.now();

      let activeModel = primaryModel;
      let activeConnection = plannedCandidate.connection;
      let activeFallbackReason: string | null = replaceExistingId
        ? `Regenerated (${activeModel.displayName})`
        : null;

      const initialAssistantMsg: NeutralMessage = {
        id: assistantId,
        conversationId: conv.id,
        role: "assistant",
        parts: [{ type: "text", text: "" }],
        createdAt: new Date().toISOString(),
        providerId: activeModel.providerId,
        modelId: activeModel.id,
        connectionLabel: activeConnection.label,
        fallbackReason: activeFallbackReason,
        regeneratedFromMessageId: replaceExistingId,
        retrievedMemoryIds: primaryContextPkg.retrievedMemories.map((m) => m.id),
        contextTokensUsed: primaryContextPkg.tokensEstimated,
      };

      setMessages((prev) =>
        replaceExistingId
          ? prev.map((m) => (m.id === replaceExistingId ? initialAssistantMsg : m))
          : [...prev, initialAssistantMsg],
      );

      setIsStreaming(true);
      let accumulated = "";
      let finalUsage: {
        promptTokens?: number;
        completionTokens?: number;
        totalTokens?: number;
      } = {};
      let streamError: { category: string; message: string } | null = null;

      try {
        for await (const evt of executeRoutedStream({
          mode: effectiveMode,
          messages: historyForPrompt,
          models,
          connections,
          adapters,
          getSecret: (ref) => vault.getSecret(ref),
          manualModelId: targetModel.id,
          allowManualFallback: replaceExistingId ? false : settings.allowManualFallback,
          qualityPriority: settings.qualityPriority,
          smartRoutingEnabled: settings.smartRoutingEnabled ?? true,
          automaticFailover: settings.automaticFailover ?? true,
          preferredProviders: settings.preferredProviders ?? [],
          providerPriority: settings.providerPriority ?? {},
          excludedModelIds: settings.excludedModelIds ?? [],
          excludedConnectionIds: settings.excludedConnectionIds ?? [],
          maxOutageRetries: settings.maxRetries ?? 2,
          requestTimeoutMs: settings.requestTimeoutMs ?? 60000,
          resolveMessagesForModel: (candidateModel) =>
            buildContextFor(candidateModel).preparedMessages,
          signal: controller.signal,
          onConnectionHealthChange: (connId, status, errorMessage) => {
            const now = new Date().toISOString();
            const failedLabel =
              connectionsRef.current.find((c) => c.id === connId)?.label ?? activeConnection.label;
            applyConnectionTelemetryUpdate(connId, {
              status,
              lastErrorCategory: errorMessage || null,
              lastResponseClassification: status,
              ...(status === "healthy"
                ? { lastSuccessfulRequestAt: now }
                : { lastFailedRequestAt: now }),
            });
            if (status === "quota-exhausted" && settings.notifyOnQuotaExhaustion !== false) {
              notify(`Quota exhausted on ${failedLabel}`);
            } else if (
              (status === "invalid-key" ||
                status === "auth-failed" ||
                status === "network-error") &&
              settings.notifyOnConnectionFailure !== false
            ) {
              notify(`${failedLabel}: ${errorMessage || status}`);
            }
          },
        })) {
          if (evt.type === "route-selected") {
            activeModel = evt.candidate.model;
            activeConnection = evt.candidate.connection;
            if (evt.fallbackOccurred && evt.fallbackReason) {
              activeFallbackReason = evt.fallbackReason;
            }
            if (effectiveMode !== "manual") {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === conv.id
                    ? {
                        ...c,
                        selectedProviderId: activeModel.providerId,
                        selectedModelId: activeModel.id,
                      }
                    : c,
                ),
              );
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      providerId: activeModel.providerId,
                      modelId: activeModel.id,
                      connectionLabel: activeConnection.label,
                      fallbackReason: activeFallbackReason,
                    }
                  : m,
              ),
            );
          } else if (evt.type === "text-delta") {
            accumulated += evt.textDelta;
            if (settings.streamResponses !== false) {
              const currentText = accumulated;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, parts: [{ type: "text", text: currentText }] } : m,
                ),
              );
            }
          } else if (evt.type === "done") {
            if (settings.streamResponses === false && accumulated) {
              const completedText = accumulated;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, parts: [{ type: "text", text: completedText }] }
                    : m,
                ),
              );
            }
            finalUsage = {
              promptTokens: evt.promptTokens,
              completionTokens: evt.completionTokens,
              totalTokens: evt.totalTokens,
            };
          } else if (evt.type === "error") {
            streamError = {
              category: evt.errorCategory,
              message: evt.errorMessage,
            };
            const fallbackOrPartial = accumulated || `Error: ${streamError!.message}`;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, parts: [{ type: "text", text: fallbackOrPartial }] }
                  : m,
              ),
            );
          }
        }
      } finally {
        clearTimeout(timeoutId);
        setIsStreaming(false);
        abortControllerRef.current = null;
      }

      // Refresh provider-reported quota headers passively from adapter if supported
      const usedAdapter = adapters.get(activeModel.providerId);
      if (usedAdapter?.getUsage && !streamError) {
        const sec = await vault.getSecret(activeConnection.secureCredentialReference);
        if (sec !== null) {
          const snap = await usedAdapter.getUsage(activeConnection, sec).catch(() => null);
          if (snap && snap.source !== "unavailable") {
            const quota: ProviderReportedQuota = {
              source: snap.source,
              remaining: snap.remainingRequests ?? snap.remainingTokens ?? null,
              unit: snap.remainingRequests !== undefined ? "requests" : "tokens",
              resetAt: snap.resetAt ?? null,
            };
            applyConnectionTelemetryUpdate(activeConnection.id, {
              lastQuotaRefreshAt: snap.lastUpdated,
              providerReportedQuota: quota,
            });
            const thresholdPct = settings.lowQuotaWarningPct ?? 15;
            const limitRow = localLimits.find((l) => l.connectionId === activeConnection.id);
            const totalLimit =
              typeof snap.remainingRequests === "number"
                ? (limitRow?.dailyRequestLimit ?? null)
                : (limitRow?.dailyTokenLimit ?? null);
            const remVal = quota.remaining;
            if (
              settings.notifyOnQuotaExhaustion !== false &&
              typeof remVal === "number" &&
              typeof totalLimit === "number" &&
              totalLimit > 0
            ) {
              const pct = Math.round((remVal / totalLimit) * 100);
              if (pct <= thresholdPct) {
                notify(`Low quota warning (${pct}% left) on ${activeConnection.label}`);
              }
            }
          }
        }
      }

      const latencyMs = Date.now() - startedAt;
      const finalCtxPkg = buildContextFor(activeModel);
      const finalMsg: NeutralMessage = {
        ...initialAssistantMsg,
        providerId: activeModel.providerId,
        modelId: activeModel.id,
        connectionLabel: activeConnection.label,
        fallbackReason: activeFallbackReason,
        retrievedMemoryIds: finalCtxPkg.retrievedMemories.map((m) => m.id),
        contextTokensUsed: finalCtxPkg.tokensEstimated,
        parts: [
          { type: "text", text: accumulated || `Error: ${streamError?.message ?? "No output"}` },
        ],
      };
      void persistedStore.saveMessage(finalMsg);

      // Record retrieval log, increment usage count, extract automatic memories, and update incremental summary
      if (settings.memoryEnabled !== false) {
        const nowIso = new Date().toISOString();
        const usedIds = new Set(finalCtxPkg.retrievedMemories.map((m) => m.id));
        const rLog = createRetrievalLogEntry({
          conversationId: conv.id,
          messageId: finalMsg.id,
          providerId: activeModel.providerId,
          modelId: activeModel.id,
          pkg: finalCtxPkg,
          diagnosticsNote: streamError ? `Stream error: ${streamError.message}` : null,
        });

        let updatedMemories = memoryDataRef.current.memories.map((m) =>
          usedIds.has(m.id) ? { ...m, usageCount: m.usageCount + 1, lastUsedAt: nowIso } : m,
        );
        const addedVersions: MemoryVersion[] = [];

        if (!replaceExistingId && settings.autoMemoryExtraction !== false && userPromptText) {
          const candidates = extractCandidateMemories(userPromptText, {
            projectId: conv.projectId ?? null,
            hasProject: Boolean(conv.projectId),
          });
          for (const cand of candidates) {
            const rec = reconcileMemoryRecord(cand, updatedMemories, {
              projectId: conv.projectId ?? null,
              conversationId: conv.id,
              sourceMessageId: lastUserMsg?.id ?? null,
              nowIso,
            });
            const supersededIds = new Set(rec.supersededRecords.map((s) => s.id));
            updatedMemories = updatedMemories.map((m) => {
              if (supersededIds.has(m.id)) {
                return rec.supersededRecords.find((s) => s.id === m.id) ?? m;
              }
              if (rec.action === "updated" && m.id === rec.record.id) {
                return rec.record;
              }
              return m;
            });
            if (rec.action !== "updated") {
              updatedMemories = [rec.record, ...updatedMemories];
            }
            addedVersions.push(...rec.versions);
          }
        }

        let nextSummaries = memoryDataRef.current.summaries;
        if (settings.autoSummarizationEnabled !== false) {
          const fullMsgs = [...historyForPrompt, finalMsg];
          const updatedSum = buildIncrementalConversationSummary(
            conv,
            fullMsgs,
            activeSummary,
            nowIso,
          );
          if (updatedSum) {
            nextSummaries = [
              updatedSum,
              ...nextSummaries.filter((s) => s.conversationId !== conv.id),
            ];
          }
        }

        persistMemoryData((prev) => ({
          ...prev,
          memories: updatedMemories,
          memoryVersions: [...addedVersions, ...prev.memoryVersions].slice(0, 300),
          summaries: nextSummaries,
          retrievalLogs: [rLog, ...prev.retrievalLogs].slice(0, 200),
        }));
      }

      if (settings.trackRequests !== false) {
        const usageEvt: UsageEvent = {
          id: `evt-${Date.now()}`,
          timestamp: new Date().toISOString(),
          connectionId: activeConnection.id,
          providerId: activeModel.providerId,
          modelId: activeModel.id,
          promptTokens: settings.trackTokens === false ? 0 : (finalUsage.promptTokens ?? null),
          completionTokens:
            settings.trackTokens === false ? 0 : (finalUsage.completionTokens ?? null),
          totalTokens: settings.trackTokens === false ? 0 : (finalUsage.totalTokens ?? null),
          tokenSource: finalUsage.totalTokens !== undefined ? "provider-reported" : "estimated",
          requestCount: 1,
          latencyMs,
          status: streamError
            ? streamError.category === "cancelled"
              ? "cancelled"
              : "error"
            : "success",
          fallbackReason: activeFallbackReason,
          errorMessage: streamError?.message ?? null,
        };
        setUsageEvents((prev) => [usageEvt, ...prev]);
        void persistedStore.recordUsageEvent(usageEvt);
      }
    },
    [
      adapters,
      applyConnectionTelemetryUpdate,
      connections,
      findLiveProviderSecret,
      geminiAdapter,
      models,
      notify,
      persistMemoryData,
      persistedStore,
      settings,
      vault,
    ],
  );

  const createNewChat = useCallback(
    (modelOverride?: ModelInfo) => {
      const targetModel = modelOverride ?? selectedModel;
      const now = new Date().toISOString();
      const newConv: Conversation = {
        id: `conv-${Date.now()}`,
        title: "New chat",
        createdAt: now,
        updatedAt: now,
        mode: modelOverride ? "manual" : settings.defaultMode,
        selectedProviderId: targetModel.providerId,
        selectedModelId: targetModel.id,
        pinned: false,
        retentionDays: profile?.defaultRetentionDays ?? 3,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
      setPendingProjectId(null);
      setActiveSection("chat");
      void persistedStore.saveConversation(newConv);
    },
    [persistedStore, profile?.defaultRetentionDays, selectedModel, settings.defaultMode],
  );

  const setConversationMode = useCallback(
    (mode: AiMode) => {
      if (!activeConversation) {
        setDefaultMode(mode);
        return;
      }
      const updated = { ...activeConversation, mode };
      setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      void persistedStore.saveConversation(updated);
    },
    [activeConversation, persistedStore, setDefaultMode],
  );

  const setConversationRetention = useCallback(
    (conversationId: string, retentionDays: number | null) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== conversationId) return c;
          const updated: Conversation = {
            ...c,
            retentionDays,
            updatedAt: new Date().toISOString(),
          };
          void persistedStore.saveConversation(updated);
          return updated;
        }),
      );
      notify(
        retentionDays === null
          ? "Chat set to Keep Forever"
          : `Auto-delete timer set to ${retentionDays} days`,
      );
    },
    [notify, persistedStore],
  );

  const switchModelMidChat = useCallback(
    (modelId: string, pinManual = false) => {
      const target = models.find((m) => m.id === modelId);
      if (!target) return;
      setPreferredModelId(target.id);
      if (pinManual) {
        setDefaultMode("manual");
      }

      if (!activeConversation) return;

      const estimatedTokens = estimateConversationTokens(activeMessages);
      const check = validateModelCompatibility(activeMessages, target, estimatedTokens);
      if (!check.compatible) {
        setCompatPrompt({
          open: true,
          targetModel: target,
          warnings: check.warnings,
          actionLabel: "switching mid-chat",
        });
        return;
      }

      const updated: Conversation = {
        ...activeConversation,
        ...(pinManual ? { mode: "manual" } : {}),
        selectedProviderId: target.providerId,
        selectedModelId: target.id,
        updatedAt: new Date().toISOString(),
      };
      setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      void persistedStore.saveConversation(updated);
    },
    [activeConversation, activeMessages, models, persistedStore, setDefaultMode],
  );

  const sendMockMessage = useCallback(
    (
      text: string,
      extraParts: NeutralMessagePart[] = [],
      sendOpts?: {
        forceImageGeneration?: boolean;
        disabledContextIds?: ReadonlySet<string>;
      },
    ) => {
      if (!text.trim() && extraParts.length === 0) return;
      stopStreaming();

      const now = new Date().toISOString();
      let targetConv = activeConversation;
      let existingConvMessages = activeMessages;

      if (!targetConv) {
        targetConv = {
          id: `conv-${Date.now()}`,
          title:
            settings.autoTitleConversations !== false && text.trim()
              ? text.trim().slice(0, 44)
              : "New chat",
          createdAt: now,
          updatedAt: now,
          mode: settings.defaultMode,
          selectedProviderId: selectedModel.providerId,
          selectedModelId: selectedModel.id,
          pinned: false,
          retentionDays: profile?.defaultRetentionDays ?? 3,
          ...(pendingProjectId ? { projectId: pendingProjectId } : {}),
        };
        setConversations((prev) => [targetConv!, ...prev]);
        setActiveConversationId(targetConv.id);
        setPendingProjectId(null);
        void persistedStore.saveConversation(targetConv);
        existingConvMessages = [];
      }

      const userParts: NeutralMessagePart[] = [];
      if (text.trim()) {
        userParts.push({ type: "text", text: text.trim() });
      }
      userParts.push(...extraParts);

      const userMsg: NeutralMessage = {
        id: `msg-${Date.now()}`,
        conversationId: targetConv.id,
        role: "user",
        parts: userParts,
        createdAt: now,
      };

      const nextHistory = [...existingConvMessages, userMsg];
      if (targetConv.mode === "manual" && !sendOpts?.forceImageGeneration) {
        const check = validateModelCompatibility(
          nextHistory,
          selectedModel,
          estimateConversationTokens(nextHistory),
        );
        if (!check.compatible) {
          setCompatPrompt({
            open: true,
            targetModel: selectedModel,
            warnings: check.warnings,
            actionLabel: "sending this message",
          });
          return;
        }
      }

      setMessages((prev) => [...prev, userMsg]);
      void persistedStore.saveMessage(userMsg);

      const updatedConv: Conversation = {
        ...targetConv,
        title:
          settings.autoTitleConversations !== false &&
          (targetConv.title === "New chat" || targetConv.title === "New workspace conversation") &&
          text.trim()
            ? text.trim().slice(0, 44)
            : targetConv.title,
        updatedAt: now,
      };
      setConversations((prev) => prev.map((c) => (c.id === updatedConv.id ? updatedConv : c)));
      void persistedStore.saveConversation(updatedConv);

      const assistantId = `msg-${Date.now() + 1}`;
      void runLiveOrSetupPrompt(
        updatedConv,
        selectedModel,
        nextHistory,
        assistantId,
        undefined,
        Boolean(sendOpts?.forceImageGeneration),
        sendOpts?.disabledContextIds,
      );
    },
    [
      activeConversation,
      activeMessages,
      persistedStore,
      profile?.defaultRetentionDays,
      runLiveOrSetupPrompt,
      selectedModel,
      settings.autoTitleConversations,
      settings.defaultMode,
      stopStreaming,
    ],
  );

  const regenerateWithModel = useCallback(
    (assistantMessageId: string, modelId: string) => {
      const targetModel = models.find((m) => m.id === modelId);
      const original = messages.find((m) => m.id === assistantMessageId);
      if (!targetModel || !original || !activeConversation) return;

      const msgIndex = activeMessages.findIndex((m) => m.id === assistantMessageId);
      const precedingHistory = msgIndex > -1 ? activeMessages.slice(0, msgIndex) : activeMessages;
      const check = validateModelCompatibility(
        precedingHistory,
        targetModel,
        estimateConversationTokens(precedingHistory),
      );
      if (!check.compatible) {
        setCompatPrompt({
          open: true,
          targetModel,
          warnings: check.warnings,
          actionLabel: "regenerating with another model",
        });
        return;
      }

      const nextId = `msg-${Date.now()}`;
      void runLiveOrSetupPrompt(
        activeConversation,
        targetModel,
        precedingHistory,
        nextId,
        assistantMessageId,
      );
    },
    [activeConversation, activeMessages, messages, models, runLiveOrSetupPrompt],
  );

  const editUserPrompt = useCallback(
    (messageId: string, newText: string) => {
      const trimmed = newText.trim();
      if (!trimmed) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const updated = {
            ...m,
            parts: [
              { type: "text" as const, text: trimmed },
              ...m.parts.filter((p) => p.type !== "text"),
            ],
          };
          void persistedStore.saveMessage(updated);
          return updated;
        }),
      );
    },
    [persistedStore],
  );

  const togglePinConversation = useCallback(
    (id: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const updated = { ...c, pinned: !c.pinned };
          void persistedStore.saveConversation(updated);
          return updated;
        }),
      );
    },
    [persistedStore],
  );

  const renameConversation = useCallback(
    (id: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const updated = { ...c, title: trimmed };
          void persistedStore.saveConversation(updated);
          return updated;
        }),
      );
    },
    [persistedStore],
  );

  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (activeConversationId === id) {
          setActiveConversationId(remaining[0]?.id ?? "");
        }
        return remaining;
      });
      setMessages((prev) => prev.filter((m) => m.conversationId !== id));
      void persistedStore.deleteConversation(id);
    },
    [activeConversationId, persistedStore],
  );

  const clearAllConversations = useCallback(async () => {
    const ids = conversations.map((c) => c.id);
    for (const id of ids) {
      await persistedStore.deleteConversation(id);
    }
    setConversations([]);
    setMessages([]);
    setActiveConversationId("");
    notify("Cleared all chat history");
  }, [conversations, notify, persistedStore]);

  const saveExportedDocument = useCallback(
    async (opts: {
      defaultFilename: string;
      format: ExportChatFormat;
      content: string;
    }): Promise<{ saved: boolean; filePath?: string }> => {
      const bridge = getDesktopBridge();
      const filterMap: Record<ExportChatFormat, { name: string; extensions: string[] }> = {
        md: { name: "Markdown", extensions: ["md"] },
        txt: { name: "Plain Text", extensions: ["txt"] },
        pdf: { name: "PDF Document", extensions: ["pdf"] },
        json: { name: "JSON", extensions: ["json"] },
        html: { name: "HTML Document", extensions: ["html"] },
      };

      if (bridge?.saveExport) {
        const res = await bridge.saveExport({
          defaultFilename: opts.defaultFilename,
          filters: [filterMap[opts.format]],
          content: opts.content,
          isPdfHtml: opts.format === "pdf",
        });
        if (res.saved) {
          notify(`Saved ${opts.defaultFilename}`);
          return { saved: true, filePath: res.filePath };
        }
        if (res.cancelled) return { saved: false };
      }

      if (opts.format === "pdf") {
        const win = window.open("", "_blank");
        if (win) {
          win.document.write(opts.content);
          win.document.close();
          win.print();
        }
        return { saved: true };
      }

      const blob = new Blob([opts.content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = opts.defaultFilename;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Exported ${opts.defaultFilename}`);
      return { saved: true };
    },
    [notify],
  );

  const validateKey = useCallback(
    async (
      providerId: string,
      rawKey: string,
      customBaseUrl?: string,
    ): Promise<ValidationResult> => {
      const adapter = adapters.get(providerId);
      if (!adapter) {
        return { valid: false, errorCategory: "invalid-request", message: "Unknown provider." };
      }
      const draft: ProviderConnection = {
        id: "draft",
        providerId,
        ownerScope: "local-user",
        label: "Draft",
        customBaseUrl: customBaseUrl?.trim() || undefined,
        secureCredentialReference: "draft",
        maskedSuffix: maskApiKey(rawKey),
        isDefault: false,
        enabled: true,
        priority: 1,
        status: "unknown",
      };
      return adapter.validateConnection(draft, rawKey);
    },
    [adapters],
  );

  const addConnection = useCallback(
    async (
      providerId: string,
      label: string,
      rawKey: string,
      validated = false,
      projectLabel?: string,
      customBaseUrl?: string,
      markAsDefault?: boolean,
      accountIdentity?: string,
      projectId?: string,
    ) => {
      const id = `conn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const ref = `vault://${providerId}/${id}`;
      const cleanedKey = rawKey.trim();
      await vault.setSecret(ref, cleanedKey);

      const cleanedAcct = accountIdentity?.trim() || undefined;
      const cleanedProject = projectLabel?.trim() || undefined;
      const cleanedProjId = projectId?.trim() || undefined;
      const cleanedUrl = customBaseUrl?.trim() || undefined;
      const fingerprintInput = cleanedKey || `${providerId}:${cleanedUrl ?? "local"}`;
      const keyFingerprint = await computeKeyFingerprint(fingerprintInput);

      const sameProvider = connections.filter((c) => c.providerId === providerId);
      const shouldBeDefault = markAsDefault === true || !sameProvider.some((c) => c.isDefault);
      const now = new Date().toISOString();

      const associatedModelIds = models.filter((m) => m.providerId === providerId).map((m) => m.id);

      const next: ProviderConnection = {
        id,
        providerId,
        ownerScope: "local-user",
        label:
          label.trim() ||
          `${getProviderMetadata(providerId)?.displayName ?? providerId} Connection`,
        ...(cleanedAcct ? { accountIdentity: cleanedAcct } : {}),
        ...(cleanedProject ? { projectLabel: cleanedProject } : {}),
        ...(cleanedProjId ? { projectId: cleanedProjId } : {}),
        ...(cleanedUrl ? { customBaseUrl: cleanedUrl } : {}),
        associatedModelIds,
        secureCredentialReference: ref,
        maskedSuffix: cleanedKey ? maskApiKey(cleanedKey) : "local",
        keyFingerprint,
        isDefault: shouldBeDefault,
        enabled: true,
        priority: sameProvider.length + 1,
        status: validated ? "healthy" : "unknown",
        createdAt: now,
        lastValidatedAt: validated ? now : null,
        lastHealthCheckAt: validated ? now : null,
        lastSuccessfulRequestAt: null,
        lastFailedRequestAt: null,
        lastQuotaRefreshAt: null,
        lastErrorCategory: null,
        lastResponseClassification: validated ? "verified" : "unverified",
      };

      const prevList = connectionsRef.current;
      const updatedPrev = shouldBeDefault
        ? prevList.map((c) =>
            c.providerId !== providerId || !c.isDefault ? c : { ...c, isDefault: false },
          )
        : prevList;
      const nextList = [...updatedPrev, next];
      connectionsRef.current = nextList;
      setConnections(nextList);
      await persistConnectionsList(nextList);
      notify(`Saved connection (${next.maskedSuffix})`);
    },
    [models, notify, persistConnectionsList, vault],
  );

  const setDefaultConnection = useCallback(
    (id: string) => {
      const prevList = connectionsRef.current;
      const target = prevList.find((c) => c.id === id);
      if (!target) return;
      const nextList = prevList.map((c) => {
        if (c.providerId !== target.providerId) return c;
        const nextDefault = c.id === id;
        return c.isDefault === nextDefault ? c : { ...c, isDefault: nextDefault };
      });
      connectionsRef.current = nextList;
      setConnections(nextList);
      void persistConnectionsList(nextList);
      notify("Updated default connection");
    },
    [notify, persistConnectionsList],
  );

  const previewKeyImport = useCallback(
    async (content: string, filename: string): Promise<KeyImportPreviewResult> => {
      const existingFps = new Set<string>();
      for (const conn of connections) {
        if (conn.keyFingerprint) {
          existingFps.add(conn.keyFingerprint);
        } else {
          const sec = await vault.getSecret(conn.secureCredentialReference);
          if (sec?.trim()) {
            existingFps.add(await computeKeyFingerprint(sec));
          }
        }
      }
      return parseKeyImportFile(content, filename, existingFps);
    },
    [connections, vault],
  );

  const commitKeyImport = useCallback(
    async (
      items: readonly ParsedImportKeyItem[],
    ): Promise<{ imported: number; skippedDuplicates: number }> => {
      const toImport = items.filter((item) => !item.isDuplicate);
      const skippedDuplicates = items.length - toImport.length;
      if (toImport.length === 0) {
        return { imported: 0, skippedDuplicates };
      }

      const prevList = connectionsRef.current;
      const defaultAssignedFor = new Set(
        prevList.filter((c) => c.isDefault).map((c) => c.providerId),
      );
      const countByProvider = new Map<string, number>();
      for (const c of prevList) {
        countByProvider.set(c.providerId, (countByProvider.get(c.providerId) ?? 0) + 1);
      }

      const now = new Date().toISOString();
      const newlyAdded: ProviderConnection[] = [];
      for (let i = 0; i < toImport.length; i++) {
        const item = toImport[i]!;
        const id = `conn-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`;
        const ref = `vault://${item.providerId}/${id}`;
        await vault.setSecret(ref, item.rawKey.trim());

        const isDefault = !defaultAssignedFor.has(item.providerId);
        defaultAssignedFor.add(item.providerId);
        const nextPriority = (countByProvider.get(item.providerId) ?? 0) + 1;
        countByProvider.set(item.providerId, nextPriority);

        const conn: ProviderConnection = {
          id,
          providerId: item.providerId,
          ownerScope: "local-user",
          label: item.label,
          ...(item.projectLabel ? { projectLabel: item.projectLabel } : {}),
          ...(item.customBaseUrl ? { customBaseUrl: item.customBaseUrl } : {}),
          associatedModelIds: models
            .filter((m) => m.providerId === item.providerId)
            .map((m) => m.id),
          secureCredentialReference: ref,
          maskedSuffix: item.maskedSuffix,
          keyFingerprint: item.keyFingerprint,
          isDefault,
          enabled: true,
          priority: nextPriority,
          status: "unknown",
          createdAt: now,
          lastValidatedAt: null,
          lastHealthCheckAt: null,
          lastErrorCategory: null,
        };
        newlyAdded.push(conn);
      }

      const nextList = [...prevList, ...newlyAdded];
      connectionsRef.current = nextList;
      setConnections(nextList);
      await persistConnectionsList(nextList);
      notify(`Imported ${newlyAdded.length} key(s); skipped ${skippedDuplicates} duplicate(s).`);
      return { imported: newlyAdded.length, skippedDuplicates };
    },
    [models, notify, persistConnectionsList, vault],
  );

  const exportEncryptedBackup = useCallback(
    async (password: string): Promise<string> => {
      const entries = [];
      for (const conn of connections) {
        const secret = await vault.getSecret(conn.secureCredentialReference);
        if (secret === null) continue;
        entries.push({
          providerId: conn.providerId,
          label: conn.label,
          projectLabel: conn.projectLabel,
          customBaseUrl: conn.customBaseUrl,
          rawKey: secret,
          isDefault: conn.isDefault,
        });
      }
      return exportEncryptedKeys(entries, password);
    },
    [connections, vault],
  );

  const importEncryptedBackup = useCallback(
    async (
      rawJson: string | null,
      password: string,
    ): Promise<{ imported: number; skippedDuplicates: number }> => {
      const sourceJson = rawJson?.trim() ? rawJson : EMBEDDED_ENCRYPTED_VAULT_JSON;
      if (!sourceJson) {
        throw new Error(
          "No built-in encrypted key vault is bundled yet. Select a .stdq.json file to restore.",
        );
      }

      const decoded = await importEncryptedKeys(sourceJson, password);
      const existingFps = new Set<string>();
      for (const conn of connections) {
        if (conn.keyFingerprint) {
          existingFps.add(conn.keyFingerprint);
        } else {
          const sec = await vault.getSecret(conn.secureCredentialReference);
          if (sec?.trim()) {
            existingFps.add(await computeKeyFingerprint(sec));
          }
        }
      }

      const parsedItems: ParsedImportKeyItem[] = [];
      for (let i = 0; i < decoded.length; i++) {
        const entry = decoded[i]!;
        const fp = await computeKeyFingerprint(
          entry.rawKey || `${entry.providerId}:${entry.label}`,
        );
        const isDuplicate = existingFps.has(fp);
        existingFps.add(fp);
        parsedItems.push({
          id: `enc-${i}`,
          providerId: entry.providerId,
          label: entry.label,
          projectLabel: entry.projectLabel,
          customBaseUrl: entry.customBaseUrl,
          rawKey: entry.rawKey,
          maskedSuffix: maskApiKey(entry.rawKey),
          keyFingerprint: fp,
          isDuplicate,
        });
      }

      return commitKeyImport(parsedItems);
    },
    [commitKeyImport, connections, vault],
  );

  const updateConnectionDetails = useCallback(
    (
      id: string,
      updates: {
        label: string;
        accountIdentity?: string;
        projectLabel?: string;
        projectId?: string;
        customBaseUrl?: string;
      },
    ) => {
      const trimmedLabel = updates.label.trim();
      if (!trimmedLabel) return;
      const nextList = connectionsRef.current.map((c) => {
        if (c.id !== id) return c;
        return {
          ...c,
          label: trimmedLabel,
          accountIdentity: updates.accountIdentity?.trim() || undefined,
          projectLabel: updates.projectLabel?.trim() || undefined,
          projectId: updates.projectId?.trim() || undefined,
          ...(updates.customBaseUrl !== undefined
            ? { customBaseUrl: updates.customBaseUrl.trim() || undefined }
            : {}),
        };
      });
      connectionsRef.current = nextList;
      setConnections(nextList);
      void persistConnectionsList(nextList);
      notify("Updated connection");
    },
    [notify, persistConnectionsList],
  );

  const moveConnectionPriority = useCallback(
    (id: string, direction: "up" | "down") => {
      const nextList = reorderConnectionPriority(connectionsRef.current, id, direction);
      connectionsRef.current = nextList;
      setConnections(nextList);
      void persistConnectionsList(nextList);
    },
    [persistConnectionsList],
  );

  const toggleConnection = useCallback(
    (id: string) => {
      const nextList = connectionsRef.current.map((c) => {
        if (c.id !== id) return c;
        const nextEnabled = !c.enabled;
        return {
          ...c,
          enabled: nextEnabled,
          status: nextEnabled
            ? ((c.lastValidatedAt ? "healthy" : "unknown") as ConnectionStatus)
            : ("disabled" as ConnectionStatus),
        };
      });
      connectionsRef.current = nextList;
      setConnections(nextList);
      void persistConnectionsList(nextList);
    },
    [persistConnectionsList],
  );

  const deleteConnection = useCallback(
    async (id: string) => {
      const prevList = connectionsRef.current;
      const target = prevList.find((c) => c.id === id);
      let nextList = prevList.filter((c) => c.id !== id);
      if (target?.isDefault) {
        const replacement = nextList.find((c) => c.providerId === target.providerId);
        if (replacement) {
          nextList = nextList.map((c) => (c.id === replacement.id ? { ...c, isDefault: true } : c));
        }
      }
      connectionsRef.current = nextList;
      setConnections(nextList);
      await persistConnectionsList(nextList);
      if (target) {
        await vault.deleteSecret(target.secureCredentialReference);
      }
      notify("Connection deleted");
    },
    [notify, persistConnectionsList, vault],
  );

  const testConnection = useCallback(
    async (id: string, silent = false) => {
      const target = connectionsRef.current.find((c) => c.id === id);
      if (!target) return;
      if (!target.enabled) {
        if (!silent) notify("Connection is disabled");
        return;
      }
      const adapter = adapters.get(target.providerId);
      if (!adapter) return;

      const meta = getProviderMetadata(target.providerId);
      const secret = (await vault.getSecret(target.secureCredentialReference)) ?? "";
      const now = new Date().toISOString();

      if ((meta?.requiresKey ?? true) && !secret.trim()) {
        const missing: ProviderConnection = {
          ...target,
          status: "invalid-key",
          lastHealthCheckAt: now,
          lastFailedRequestAt: now,
          lastErrorCategory: "Missing credential in vault — delete or reconnect key",
          lastResponseClassification: "missing-credential",
        };
        const nextList = connectionsRef.current.map((c) => (c.id === id ? missing : c));
        connectionsRef.current = nextList;
        setConnections(nextList);
        await persistConnectionsList(nextList);
        if (!silent) notify("No stored secret found; delete or reconnect API key");
        return;
      }

      const res = await adapter.validateConnection(target, secret);
      let quotaSnap: ProviderReportedQuota | null = target.providerReportedQuota ?? null;
      if (res.valid && adapter.getUsage) {
        const snap = await adapter.getUsage(target, secret).catch(() => null);
        if (snap && snap.source !== "unavailable") {
          quotaSnap = {
            source: snap.source,
            remaining: snap.remainingRequests ?? snap.remainingTokens ?? null,
            unit: snap.remainingRequests !== undefined ? "requests" : "tokens",
            resetAt: snap.resetAt ?? null,
          };
        }
      }

      const status: ConnectionStatus = res.valid
        ? "healthy"
        : mapErrorCategoryToStatus(res.errorCategory);

      const updated: ProviderConnection = {
        ...target,
        status,
        lastValidatedAt: res.valid ? now : target.lastValidatedAt,
        lastHealthCheckAt: now,
        lastQuotaRefreshAt: quotaSnap ? now : target.lastQuotaRefreshAt,
        lastSuccessfulRequestAt: res.valid ? now : target.lastSuccessfulRequestAt,
        lastFailedRequestAt: !res.valid ? now : target.lastFailedRequestAt,
        lastErrorCategory: res.valid ? null : (res.message ?? res.errorCategory ?? "Error"),
        lastResponseClassification: res.valid ? "healthy" : (res.errorCategory ?? "unknown"),
        providerReportedQuota: quotaSnap,
      };
      const nextList = connectionsRef.current.map((c) => (c.id === id ? updated : c));
      connectionsRef.current = nextList;
      setConnections(nextList);
      await persistConnectionsList(nextList);
      if (!silent) {
        notify(res.valid ? `${target.label} is healthy` : (res.message ?? "Health check failed"));
      }
    },
    [adapters, notify, persistConnectionsList, vault],
  );

  // Controlled paced health refresh across enabled connections (never bursts 100 requests at once)
  const refreshConnectionsHealth = useCallback(
    async (providerIdFilter?: string) => {
      const targets = connectionsRef.current.filter(
        (c) => c.enabled && (!providerIdFilter || c.providerId === providerIdFilter),
      );
      if (targets.length === 0) {
        notify("No enabled connections to refresh");
        return;
      }
      setHealthRefreshing(true);
      try {
        for (let i = 0; i < targets.length; i++) {
          await testConnection(targets[i]!.id, true);
          if (i < targets.length - 1) {
            await new Promise((r) => setTimeout(r, 150));
          }
        }
        notify(`Refreshed health for ${targets.length} connection(s)`);
      } finally {
        setHealthRefreshing(false);
      }
    },
    [notify, testConnection],
  );

  const cleanDuplicateAndCorruptConnections = useCallback(async () => {
    const prevList = connectionsRef.current;
    const seenFingerprints = new Set<string>();
    const defaultAssigned = new Set<string>();
    const kept: ProviderConnection[] = [];
    let removedCount = 0;

    const corruptedFieldNames = new Set([
      "ivbase64",
      "saltbase64",
      "ciphertextbase64",
      "kdf",
      "format",
    ]);

    for (const conn of prevList) {
      const lowerLabel = conn.label.trim().toLowerCase();
      if (corruptedFieldNames.has(lowerLabel)) {
        removedCount += 1;
        await vault.deleteSecret(conn.secureCredentialReference);
        continue;
      }

      if (vault.kind !== "memory" && (getProviderMetadata(conn.providerId)?.requiresKey ?? true)) {
        const sec = await vault.getSecret(conn.secureCredentialReference);
        if (!sec || !sec.trim()) {
          removedCount += 1;
          await vault.deleteSecret(conn.secureCredentialReference);
          continue;
        }
      }

      if (conn.keyFingerprint && seenFingerprints.has(conn.keyFingerprint)) {
        removedCount += 1;
        await vault.deleteSecret(conn.secureCredentialReference);
        continue;
      }

      if (conn.keyFingerprint) seenFingerprints.add(conn.keyFingerprint);
      const canBeDefault = !defaultAssigned.has(conn.providerId);
      const fixedIsDefault = conn.isDefault && canBeDefault;
      if (fixedIsDefault) defaultAssigned.add(conn.providerId);

      const normalized: ProviderConnection =
        fixedIsDefault !== conn.isDefault ? { ...conn, isDefault: fixedIsDefault } : conn;
      kept.push(normalized);
    }

    // Ensure at least one default per provider if any remain
    for (let i = 0; i < kept.length; i++) {
      const c = kept[i]!;
      if (!defaultAssigned.has(c.providerId)) {
        defaultAssigned.add(c.providerId);
        kept[i] = { ...c, isDefault: true };
      }
    }

    connectionsRef.current = kept;
    setConnections(kept);
    await persistConnectionsList(kept);
    notify(
      removedCount > 0
        ? `Cleaned ${removedCount} duplicate/invalid entry(s)`
        : "Normalized default flags (no duplicates found)",
    );
  }, [notify, persistConnectionsList, vault]);

  const refreshModelsForProvider = useCallback(
    async (providerId = "google-gemini") => {
      const adapter = adapters.get(providerId);
      if (!adapter) return;
      const liveCred = await findLiveProviderSecret(providerId);
      if (!liveCred && (getProviderMetadata(providerId)?.requiresKey ?? true)) {
        notify(
          `Configure a ${getProviderMetadata(providerId)?.displayName ?? providerId} key first`,
        );
        return;
      }
      try {
        const fetched = await adapter.listModels(liveCred?.secret);
        setModels((prev) => [...fetched, ...prev.filter((m) => m.providerId !== providerId)]);
        notify(`Refreshed ${fetched.length} models`);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to refresh models");
      }
    },
    [adapters, findLiveProviderSecret, notify],
  );

  // Full Application Backup & Restore (Section 9)
  const createWorkspaceBackup = useCallback(
    async (opts: { includeCredentials: boolean; password?: string }): Promise<string> => {
      let encryptedKeysEnvelope: string | null = null;
      if (opts.includeCredentials) {
        if (!opts.password || opts.password.trim().length < 6) {
          throw new Error("Password (min 6 chars) is required to include encrypted credentials.");
        }
        encryptedKeysEnvelope = await exportEncryptedBackup(opts.password);
      }

      const connectionMetadata = connections.map((c) => ({
        ...c,
        secureCredentialReference: opts.includeCredentials
          ? c.secureCredentialReference
          : "reconnect-required",
      }));

      return JSON.stringify(
        {
          format: "std-quora-backup",
          version: 2,
          createdAt: new Date().toISOString(),
          profile,
          settings,
          conversations,
          messages,
          usageEvents,
          localLimits,
          connections: connectionMetadata,
          memoryWorkspace: memoryDataRef.current,
          encryptedKeysEnvelope,
        },
        null,
        2,
      );
    },
    [
      connections,
      conversations,
      exportEncryptedBackup,
      localLimits,
      messages,
      profile,
      settings,
      usageEvents,
    ],
  );

  const previewWorkspaceBackup = useCallback(
    (rawJson: string): BackupPreviewSummary => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson) as Record<string, unknown>;
      } catch {
        return {
          valid: false,
          error: "Invalid JSON backup file.",
          version: 0,
          createdAt: "",
          conversationCount: 0,
          messageCount: 0,
          connectionCount: 0,
          usageEventCount: 0,
          hasSettings: false,
          hasUsageHistory: false,
          includesEncryptedCredentials: false,
          duplicateConversationCount: 0,
          duplicateConnectionCount: 0,
        };
      }

      const fmt = parsed.format;
      if (fmt !== "std-quora-backup" && fmt !== "std-quora-workspace-backup") {
        return {
          valid: false,
          error: "Unsupported backup format.",
          version: 0,
          createdAt: "",
          conversationCount: 0,
          messageCount: 0,
          connectionCount: 0,
          usageEventCount: 0,
          hasSettings: false,
          hasUsageHistory: false,
          includesEncryptedCredentials: false,
          duplicateConversationCount: 0,
          duplicateConnectionCount: 0,
        };
      }

      const backupConvs = Array.isArray(parsed.conversations)
        ? (parsed.conversations as Conversation[])
        : [];
      const backupMsgs = Array.isArray(parsed.messages)
        ? (parsed.messages as NeutralMessage[])
        : [];
      const backupConns = Array.isArray(parsed.connections)
        ? (parsed.connections as ProviderConnection[])
        : [];
      const backupUsage = Array.isArray(parsed.usageEvents)
        ? (parsed.usageEvents as UsageEvent[])
        : [];

      const existingConvIds = new Set(conversations.map((c) => c.id));
      const existingConnFps = new Set(connections.map((c) => c.keyFingerprint).filter(Boolean));

      const duplicateConversationCount = backupConvs.filter((c) =>
        existingConvIds.has(c.id),
      ).length;
      const duplicateConnectionCount = backupConns.filter(
        (c) => c.keyFingerprint && existingConnFps.has(c.keyFingerprint),
      ).length;

      return {
        valid: true,
        version: Number(parsed.version ?? 1),
        createdAt: String(parsed.createdAt ?? parsed.exportedAt ?? new Date().toISOString()),
        conversationCount: backupConvs.length,
        messageCount: backupMsgs.length,
        connectionCount: backupConns.length,
        usageEventCount: backupUsage.length,
        hasSettings: Boolean(parsed.settings),
        hasUsageHistory: backupUsage.length > 0,
        includesEncryptedCredentials: Boolean(parsed.encryptedKeysEnvelope),
        duplicateConversationCount,
        duplicateConnectionCount,
        rawPayload: parsed,
      };
    },
    [connections, conversations],
  );

  const restoreWorkspaceBackup = useCallback(
    async (
      preview: BackupPreviewSummary,
      mode: "merge" | "replace",
      password?: string,
    ): Promise<void> => {
      if (!preview.valid || !preview.rawPayload) {
        throw new Error(preview.error ?? "Invalid backup preview.");
      }

      const parsed = preview.rawPayload;
      const backupConvs = (parsed.conversations as Conversation[] | undefined) ?? [];
      const backupMsgs = (parsed.messages as NeutralMessage[] | undefined) ?? [];
      const backupConns = (parsed.connections as ProviderConnection[] | undefined) ?? [];
      const backupUsage = Array.isArray(parsed.usageEvents)
        ? (parsed.usageEvents as UsageEvent[])
        : [];
      const backupLimits = (parsed.localLimits as LocalAllowanceLimit[] | undefined) ?? [];
      const backupMem = parsed.memoryWorkspace as Partial<MemoryWorkspaceData> | undefined;

      if (parsed.profile) {
        await persistProfile(parsed.profile as UserProfile);
      }
      if (parsed.settings) {
        const merged = { ...DEFAULT_USER_SETTINGS, ...(parsed.settings as Partial<UserSettings>) };
        setSettingsState(merged);
        persistSettings(merged);
      }

      if (mode === "replace") {
        for (const c of conversations) {
          await persistedStore.deleteConversation(c.id);
        }
        for (const c of connectionsRef.current) {
          await vault.deleteSecret(c.secureCredentialReference);
        }
        connectionsRef.current = [];
        setConnections([]);
        await persistConnectionsList([]);
        await persistedStore.clearUsageEvents();

        for (const c of backupConvs) await persistedStore.saveConversation(c);
        for (const m of backupMsgs) await persistedStore.saveMessage(m);
        for (const u of backupUsage) await persistedStore.recordUsageEvent(u);
        for (const l of backupLimits) await persistedStore.saveLocalAllowanceLimit(l);

        setConversations(backupConvs);
        setMessages(backupMsgs);
        setUsageEvents(backupUsage);
        setLocalLimits(backupLimits);
        setActiveConversationId(backupConvs[0]?.id ?? "");
      } else {
        // Merge without duplicating existing IDs
        const existingConvIds = new Set(conversations.map((c) => c.id));
        const newConvs = backupConvs.filter((c) => !existingConvIds.has(c.id));
        const existingMsgIds = new Set(messages.map((m) => m.id));
        const newMsgs = backupMsgs.filter((m) => !existingMsgIds.has(m.id));
        const existingEvtIds = new Set(usageEvents.map((e) => e.id));
        const newEvts = backupUsage.filter((e) => !existingEvtIds.has(e.id));

        for (const c of newConvs) await persistedStore.saveConversation(c);
        for (const m of newMsgs) await persistedStore.saveMessage(m);
        for (const u of newEvts) await persistedStore.recordUsageEvent(u);
        for (const l of backupLimits) await persistedStore.saveLocalAllowanceLimit(l);

        setConversations((prev) => [...newConvs, ...prev]);
        setMessages((prev) => [...prev, ...newMsgs]);
        setUsageEvents((prev) => [...newEvts, ...prev]);
      }

      if (backupMem) {
        const bProjs = Array.isArray(backupMem.projects) ? backupMem.projects : [];
        const bMems = Array.isArray(backupMem.memories) ? backupMem.memories : [];
        const bVers = Array.isArray(backupMem.memoryVersions) ? backupMem.memoryVersions : [];
        const bSums = Array.isArray(backupMem.summaries) ? backupMem.summaries : [];
        const bTl = Array.isArray(backupMem.timelineEvents) ? backupMem.timelineEvents : [];
        const bFiles = Array.isArray(backupMem.fileReferences) ? backupMem.fileReferences : [];
        const bLogs = Array.isArray(backupMem.retrievalLogs) ? backupMem.retrievalLogs : [];

        if (mode === "replace") {
          persistMemoryData({
            projects: bProjs,
            memories: bMems,
            memoryVersions: bVers,
            summaries: bSums,
            timelineEvents: bTl,
            fileReferences: bFiles,
            retrievalLogs: bLogs,
          });
        } else {
          persistMemoryData((prev) => {
            const pIds = new Set(prev.projects.map((p) => p.id));
            const mIds = new Set(prev.memories.map((m) => m.id));
            const vIds = new Set(prev.memoryVersions.map((v) => v.id));
            const sIds = new Set(prev.summaries.map((s) => s.id));
            const tIds = new Set(prev.timelineEvents.map((t) => t.id));
            const fIds = new Set(prev.fileReferences.map((f) => f.id));
            return {
              projects: [...prev.projects, ...bProjs.filter((p) => !pIds.has(p.id))],
              memories: [...prev.memories, ...bMems.filter((m) => !mIds.has(m.id))],
              memoryVersions: [...prev.memoryVersions, ...bVers.filter((v) => !vIds.has(v.id))],
              summaries: [...prev.summaries, ...bSums.filter((s) => !sIds.has(s.id))],
              timelineEvents: [...prev.timelineEvents, ...bTl.filter((t) => !tIds.has(t.id))],
              fileReferences: [...prev.fileReferences, ...bFiles.filter((f) => !fIds.has(f.id))],
              retrievalLogs: prev.retrievalLogs,
            };
          });
        }
      }

      // Restore credentials OR restore connection metadata requiring credential reconnection
      if (typeof parsed.encryptedKeysEnvelope === "string" && parsed.encryptedKeysEnvelope) {
        if (!password) {
          throw new Error("Backup contains encrypted credentials — enter backup password.");
        }
        await importEncryptedBackup(parsed.encryptedKeysEnvelope, password);
      } else if (backupConns.length > 0) {
        const existingFps = new Set(connections.map((c) => c.keyFingerprint).filter(Boolean));
        const restoredMeta: ProviderConnection[] = [];
        for (const metaConn of backupConns) {
          if (
            mode === "merge" &&
            metaConn.keyFingerprint &&
            existingFps.has(metaConn.keyFingerprint)
          ) {
            continue;
          }
          const disconnected: ProviderConnection = {
            ...metaConn,
            secureCredentialReference: "reconnect-required",
            status: "unknown",
            lastErrorCategory: "Credential excluded from backup; reconnect API key",
            lastResponseClassification: "missing-credential",
          };
          restoredMeta.push(disconnected);
        }
        const finalConns =
          mode === "replace" ? restoredMeta : [...connectionsRef.current, ...restoredMeta];
        connectionsRef.current = finalConns;
        setConnections(finalConns);
        await persistConnectionsList(finalConns);
        if (restoredMeta.length > 0) {
          notify(
            `Restored ${restoredMeta.length} connection metadata record(s) — reconnect API keys to activate.`,
          );
          return;
        }
      }

      notify(`Backup restored (${mode} mode)`);
    },
    [
      connections,
      conversations,
      importEncryptedBackup,
      messages,
      notify,
      persistProfile,
      persistSettings,
      persistedStore,
      usageEvents,
      vault,
    ],
  );

  const importFullWorkspaceBackup = useCallback(
    async (rawJson: string, password?: string): Promise<void> => {
      const preview = previewWorkspaceBackup(rawJson);
      if (!preview.valid) {
        throw new Error(preview.error ?? "Invalid backup file.");
      }
      await restoreWorkspaceBackup(preview, "merge", password);
    },
    [previewWorkspaceBackup, restoreWorkspaceBackup],
  );

  const saveLocalProfileName = useCallback(
    async (displayName: string, defaultRetentionDays?: number) => {
      const now = new Date().toISOString();
      const next: UserProfile = {
        displayName: displayName.trim(),
        defaultRetentionDays: defaultRetentionDays ?? profile?.defaultRetentionDays ?? 3,
        createdAt: profile?.createdAt ?? now,
        updatedAt: now,
      };
      await persistProfile(next);
      notify(`Saved profile for ${next.displayName}`);
    },
    [notify, persistProfile, profile],
  );

  const saveLocalAllowance = useCallback(
    (connectionId: string, dailyTokenLimit: number | null, dailyRequestLimit: number | null) => {
      const limit: LocalAllowanceLimit = {
        connectionId,
        dailyTokenLimit,
        dailyRequestLimit,
        updatedAt: new Date().toISOString(),
      };
      setLocalLimits((prev) => [...prev.filter((l) => l.connectionId !== connectionId), limit]);
      void persistedStore.saveLocalAllowanceLimit(limit);
      notify("Saved local estimate");
    },
    [notify, persistedStore],
  );

  const resetLocalEstimates = useCallback(() => {
    setUsageEvents([]);
    void persistedStore.clearUsageEvents();
    notify("Cleared usage history");
  }, [notify, persistedStore]);

  const addLocalDocumentFile = useCallback(
    async (file: File) => {
      const validation = validateDocumentFile(file.name, file.size);
      if (!validation.valid) {
        notify(validation.reason ?? "Unsupported document file");
        return;
      }
      const buffer = await file.arrayBuffer();
      const extracted = extractTextLocallyFromBytes(file.name, new Uint8Array(buffer));
      const chunks = chunkDocumentText(extracted.text);
      const doc: MockDocumentItem = {
        id: `doc-${Date.now()}`,
        name: file.name,
        mimeType: file.type || "text/plain",
        sizeBytes: file.size,
        pageCount: extracted.pageCount,
        extractionStatus: chunks.length > 1 ? "chunked" : "local-ready",
        chunks: Math.max(1, chunks.length),
        extractedText: extracted.text.slice(0, 16000),
      };
      setDocuments((prev) => [doc, ...prev]);
      notify(extracted.warning ?? `Extracted ${file.name}`);
    },
    [notify],
  );

  const checkForUpdates = useCallback(async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.checkUpdates) {
      return {
        status: "unavailable",
        message: "Desktop update check is only available in the Windows app.",
      };
    }
    return bridge.checkUpdates();
  }, []);

  const downloadUpdate = useCallback(
    async (
      downloadUrl: string,
      checksumManifestUrl: string | null | undefined,
      version: string,
    ) => {
      const bridge = getDesktopBridge();
      if (!bridge?.downloadUpdate) {
        return { ok: false, message: "Desktop updater unavailable." };
      }
      return bridge.downloadUpdate({ downloadUrl, checksumManifestUrl, version });
    },
    [],
  );

  const installUpdate = useCallback(async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.installUpdate) {
      return { ok: false, message: "Desktop updater unavailable." };
    }
    return bridge.installUpdate();
  }, []);

  const openLogs = useCallback(async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.openLogs) {
      notify("Logs folder is available on Desktop builds");
      return;
    }
    await bridge.openLogs();
  }, [notify]);

  const getDiagnostics = useCallback(async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.getDiagnostics) return null;
    return bridge.getDiagnostics();
  }, []);

  const getLoginItemSettings = useCallback(async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.getLoginItemSettings) {
      return { openAtLogin: false, supported: false };
    }
    return bridge.getLoginItemSettings();
  }, []);

  const setLoginItemSettings = useCallback(
    async (openAtLogin: boolean) => {
      const bridge = getDesktopBridge();
      if (!bridge?.setLoginItemSettings) {
        return { openAtLogin: false, supported: false };
      }
      const res = await bridge.setLoginItemSettings(openAtLogin);
      if (res.supported) {
        notify(
          res.openAtLogin
            ? "Enabled launch on Windows startup"
            : "Disabled launch on Windows startup",
        );
      }
      return res;
    },
    [notify],
  );

  // --- Provider-Independent Memory & Project Workspace Actions ---
  const createProject = useCallback(
    (input: {
      name: string;
      description?: string;
      goals?: string;
      techStack?: string[];
      currentPhase?: string;
    }) => {
      const name = input.name.trim();
      if (!name) return null;
      const now = new Date().toISOString();
      const proj: ProjectWorkspace = {
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        description: input.description?.trim() ?? "",
        goals: input.goals?.trim() ?? "",
        techStack: input.techStack ?? [],
        architectureDecisions: [],
        uiRequirements: [],
        importantFeatures: [],
        completedFeatures: [],
        pendingTasks: [],
        knownBugs: [],
        currentPhase: input.currentPhase?.trim() || "Active",
        futureImprovements: [],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const tl: ProjectTimelineEvent = {
        id: `tl-${Date.now()}`,
        projectId: proj.id,
        conversationId: null,
        eventType: "project-created",
        title: `Created project "${proj.name}"`,
        detail: proj.goals || proj.description,
        createdAt: now,
      };
      persistMemoryData((prev) => ({
        ...prev,
        projects: [proj, ...prev.projects],
        timelineEvents: [tl, ...prev.timelineEvents],
      }));
      notify(`Created project ${proj.name}`);
      return proj;
    },
    [notify, persistMemoryData],
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<ProjectWorkspace>) => {
      const now = new Date().toISOString();
      persistMemoryData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)),
      }));
      notify("Updated project");
    },
    [notify, persistMemoryData],
  );

  const deleteProject = useCallback(
    (id: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.projectId !== id) return c;
          const updated = { ...c, projectId: null };
          void persistedStore.saveConversation(updated);
          return updated;
        }),
      );
      persistMemoryData((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== id),
      }));
      notify("Deleted project (conversations detached)");
    },
    [notify, persistMemoryData, persistedStore],
  );

  const setConversationProject = useCallback(
    (conversationId: string | null, projectId: string | null) => {
      if (!conversationId) {
        setPendingProjectId(projectId);
        return;
      }
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== conversationId) return c;
          const updated: Conversation = { ...c, projectId };
          void persistedStore.saveConversation(updated);
          return updated;
        }),
      );
    },
    [persistedStore],
  );

  const addProjectTimelineEvent = useCallback(
    (
      projectId: string,
      input: { eventType: ProjectTimelineEventType; title: string; detail?: string },
    ) => {
      const ev: ProjectTimelineEvent = {
        id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        projectId,
        conversationId: activeConversation?.id ?? null,
        eventType: input.eventType,
        title: input.title.trim(),
        detail: input.detail?.trim() ?? "",
        createdAt: new Date().toISOString(),
      };
      persistMemoryData((prev) => ({
        ...prev,
        timelineEvents: [ev, ...prev.timelineEvents],
      }));
    },
    [activeConversation?.id, persistMemoryData],
  );

  const indexProjectFile = useCallback(
    (
      projectId: string,
      input: { fileName: string; mimeType: string; sizeBytes: number; extractedText: string },
    ): ProjectFileReference | null => {
      const cleanName = input.fileName.trim();
      const sanitizedText = sanitizeMemoryText(input.extractedText).trim();
      if (!cleanName || !sanitizedText) {
        notify("Could not index file: empty or invalid content.");
        return null;
      }
      if (containsSecretOrCredential(sanitizedText)) {
        notify("Refused to index file containing API keys or credentials.");
        return null;
      }
      const now = new Date().toISOString();
      const excerpt = sanitizedText.slice(0, 2000);
      const summaryLine = sanitizedText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(" ")
        .slice(0, 220);
      const contentHash = computeDeterministicHash(sanitizedText);

      const existing = memoryDataRef.current.fileReferences.find(
        (f) => f.projectId === projectId && f.fileName === cleanName,
      );
      const refItem: ProjectFileReference = {
        id: existing?.id ?? `pfile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId,
        conversationId: activeConversation?.id ?? null,
        fileName: cleanName,
        filePath: null,
        mimeType: input.mimeType || "text/plain",
        sizeBytes: Math.max(0, input.sizeBytes),
        contentHash,
        summary: summaryLine || cleanName,
        excerpt,
        indexedAt: now,
      };

      persistMemoryData((prev) => ({
        ...prev,
        fileReferences: existing
          ? prev.fileReferences.map((f) => (f.id === existing.id ? refItem : f))
          : [refItem, ...prev.fileReferences],
      }));
      notify(`Indexed "${cleanName}" into project knowledge`);
      return refItem;
    },
    [activeConversation?.id, notify, persistMemoryData],
  );

  const removeProjectFileReference = useCallback(
    (fileRefId: string) => {
      persistMemoryData((prev) => ({
        ...prev,
        fileReferences: prev.fileReferences.filter((f) => f.id !== fileRefId),
      }));
      notify("Removed indexed file from project");
    },
    [notify, persistMemoryData],
  );

  const addManualMemory = useCallback(
    (input: {
      scope: MemoryScope;
      projectId?: string | null;
      category: MemoryCategory;
      title: string;
      content: string;
      confidence?: MemoryConfidence;
      importance?: number;
    }): boolean => {
      if (containsSecretOrCredential(input.content) || containsSecretOrCredential(input.title)) {
        notify("Refused to save API key, token, or password as memory.");
        return false;
      }
      const now = new Date().toISOString();
      const rec = reconcileMemoryRecord(
        {
          scope: input.scope,
          category: input.category,
          title: sanitizeMemoryText(input.title).slice(0, 120) || "Memory",
          content: sanitizeMemoryText(input.content),
          confidence: input.confidence ?? "confirmed",
          importance: input.importance ?? 7,
          reason: "Added manually by user",
          isCorrection: false,
        },
        memoryDataRef.current.memories,
        {
          projectId: input.projectId ?? null,
          conversationId: activeConversation?.id ?? null,
          nowIso: now,
        },
      );
      persistMemoryData((prev) => {
        const nextMems =
          rec.action === "updated"
            ? prev.memories.map((m) => (m.id === rec.record.id ? rec.record : m))
            : [rec.record, ...prev.memories];
        return {
          ...prev,
          memories: nextMems,
          memoryVersions: [...rec.versions, ...prev.memoryVersions].slice(0, 300),
        };
      });
      notify("Saved memory");
      return true;
    },
    [activeConversation?.id, notify, persistMemoryData],
  );

  const updateMemoryRecord = useCallback(
    (id: string, patch: { title?: string; content?: string; confidence?: MemoryConfidence }) => {
      if (patch.content && containsSecretOrCredential(patch.content)) {
        notify("Refused to store API key or credential inside memory.");
        return;
      }
      const now = new Date().toISOString();
      persistMemoryData((prev) => {
        const target = prev.memories.find((m) => m.id === id);
        if (!target) return prev;
        const nextContent = patch.content ? sanitizeMemoryText(patch.content) : target.content;
        const newVer: MemoryVersion | null =
          nextContent !== target.content
            ? {
                id: `mver-${Date.now()}`,
                memoryId: target.id,
                previousContent: target.content,
                newContent: nextContent,
                changeReason: "Edited in Memory Inspector",
                createdAt: now,
              }
            : null;
        return {
          ...prev,
          memories: prev.memories.map((m) =>
            m.id === id
              ? {
                  ...m,
                  title: patch.title?.trim() || m.title,
                  content: nextContent,
                  confidence: patch.confidence ?? m.confidence,
                  status: patch.confidence === "outdated" ? "outdated" : m.status,
                  updatedAt: now,
                }
              : m,
          ),
          memoryVersions: newVer
            ? [newVer, ...prev.memoryVersions].slice(0, 300)
            : prev.memoryVersions,
        };
      });
      notify("Updated memory");
    },
    [notify, persistMemoryData],
  );

  const toggleMemoryStatus = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistMemoryData((prev) => ({
        ...prev,
        memories: prev.memories.map((m) =>
          m.id === id
            ? { ...m, status: m.status === "disabled" ? "active" : "disabled", updatedAt: now }
            : m,
        ),
      }));
    },
    [persistMemoryData],
  );

  const deleteMemoryRecord = useCallback(
    (id: string) => {
      persistMemoryData((prev) => ({
        ...prev,
        memories: prev.memories.filter((m) => m.id !== id),
      }));
      notify("Deleted memory");
    },
    [notify, persistMemoryData],
  );

  const clearMemoriesByScope = useCallback(
    (opts: { scope?: MemoryScope; projectId?: string | null; conversationId?: string | null }) => {
      persistMemoryData((prev) => ({
        ...prev,
        memories: prev.memories.filter((m) => {
          if (opts.projectId && m.projectId === opts.projectId) return false;
          if (opts.conversationId && m.conversationId === opts.conversationId) return false;
          if (opts.scope && !opts.projectId && !opts.conversationId && m.scope === opts.scope) {
            return false;
          }
          return true;
        }),
      }));
      notify("Cleared scoped memories");
    },
    [notify, persistMemoryData],
  );

  const exportMemoryJson = useCallback((): string => {
    return JSON.stringify(
      {
        format: "std-quora-memory-export",
        version: 1,
        exportedAt: new Date().toISOString(),
        ...memoryDataRef.current,
      },
      null,
      2,
    );
  }, []);

  const importMemoryJson = useCallback(
    (rawJson: string): { importedMemories: number; importedProjects: number } => {
      const parsed = JSON.parse(rawJson) as Partial<MemoryWorkspaceData> & { format?: string };
      if (parsed.format && parsed.format !== "std-quora-memory-export") {
        throw new Error("Unsupported memory export format.");
      }
      const inMems = Array.isArray(parsed.memories) ? parsed.memories : [];
      const inProjs = Array.isArray(parsed.projects) ? parsed.projects : [];
      const safeMems = inMems.filter((m) => !containsSecretOrCredential(m.content));

      let importedMemories = 0;
      let importedProjects = 0;
      persistMemoryData((prev) => {
        const existingMemIds = new Set(prev.memories.map((m) => m.id));
        const existingProjIds = new Set(prev.projects.map((p) => p.id));
        const newMems = safeMems.filter((m) => !existingMemIds.has(m.id));
        const newProjs = inProjs.filter((p) => !existingProjIds.has(p.id));
        importedMemories = newMems.length;
        importedProjects = newProjs.length;
        return {
          ...prev,
          projects: [...prev.projects, ...newProjs],
          memories: [...newMems, ...prev.memories],
        };
      });
      notify(`Imported ${importedMemories} memory record(s) and ${importedProjects} project(s).`);
      return { importedMemories, importedProjects };
    },
    [notify, persistMemoryData],
  );

  const allPersonas = useMemo<PersonaPreset[]>(
    () => [...BUILT_IN_PERSONAS, ...(settings.customPersonas ?? [])],
    [settings.customPersonas],
  );

  const activePersona = useMemo<PersonaPreset>(
    () =>
      allPersonas.find(
        (p) => p.id === (activeConversation?.personaId ?? settings.activePersonaId ?? "default"),
      ) ?? BUILT_IN_PERSONAS[0]!,
    [activeConversation?.personaId, allPersonas, settings.activePersonaId],
  );

  const setConversationPersona = useCallback(
    (personaId: string) => {
      updateSettings({ activePersonaId: personaId });
      if (activeConversation) {
        const updated: Conversation = { ...activeConversation, personaId };
        setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        void persistedStore.saveConversation(updated);
      }
      notify(`Switched persona: ${allPersonas.find((p) => p.id === personaId)?.name ?? "Default"}`);
    },
    [activeConversation, allPersonas, notify, persistedStore, updateSettings],
  );

  const addCustomPersona = useCallback(
    (input: { name: string; description: string; systemPrompt: string }) => {
      const name = input.name.trim();
      const systemPrompt = input.systemPrompt.trim();
      if (!name || !systemPrompt) return null;
      const created = {
        id: `persona-${Date.now()}`,
        name,
        description: input.description.trim(),
        systemPrompt,
      };
      updateSettings({ customPersonas: [...(settings.customPersonas ?? []), created] });
      notify(`Saved persona "${name}"`);
      return created;
    },
    [notify, settings.customPersonas, updateSettings],
  );

  const deleteCustomPersona = useCallback(
    (id: string) => {
      const next = (settings.customPersonas ?? []).filter((p) => p.id !== id);
      updateSettings({
        customPersonas: next,
        ...(settings.activePersonaId === id ? { activePersonaId: "default" } : {}),
      });
      notify("Deleted custom persona");
    },
    [notify, settings.activePersonaId, settings.customPersonas, updateSettings],
  );

  const updateCustomPersona = useCallback(
    (id: string, input: { name: string; description: string; systemPrompt: string }): boolean => {
      const name = input.name.trim();
      const systemPrompt = input.systemPrompt.trim();
      if (!name || !systemPrompt) return false;
      const existing = settings.customPersonas ?? [];
      if (!existing.some((p) => p.id === id)) return false;
      updateSettings({
        customPersonas: existing.map((p) =>
          p.id === id ? { ...p, name, description: input.description.trim(), systemPrompt } : p,
        ),
      });
      notify(`Updated persona "${name}"`);
      return true;
    },
    [notify, settings.customPersonas, updateSettings],
  );

  const duplicatePersona = useCallback(
    (id: string) => {
      const src = allPersonas.find((p) => p.id === id);
      if (!src) return null;
      const copyName = `${src.name} (Copy)`;
      const created = {
        id: `persona-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: copyName,
        description: src.description,
        systemPrompt: src.systemPrompt || "Respond accurately and concisely.",
      };
      updateSettings({ customPersonas: [...(settings.customPersonas ?? []), created] });
      notify(`Duplicated persona "${src.name}"`);
      return created;
    },
    [allPersonas, notify, settings.customPersonas, updateSettings],
  );

  const persistPromptLibrary = useCallback((next: PromptTemplate[]) => {
    setPromptLibrary(next);
    try {
      localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore localStorage quota errors
    }
  }, []);

  const addPromptTemplate = useCallback(
    (input: { title: string; description?: string; tags?: string[]; content: string }) => {
      const title = input.title.trim();
      const content = input.content.trim();
      if (!title || !content) return null;
      const now = new Date().toISOString();
      const item: PromptTemplate = {
        id: `prompt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        description: (input.description ?? "").trim(),
        tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
        content,
        createdAt: now,
        updatedAt: now,
      };
      persistPromptLibrary([item, ...promptLibrary]);
      notify(`Saved prompt "${title}"`);
      return item;
    },
    [notify, persistPromptLibrary, promptLibrary],
  );

  const updatePromptTemplate = useCallback(
    (
      id: string,
      input: { title: string; description?: string; tags?: string[]; content: string },
    ): boolean => {
      const title = input.title.trim();
      const content = input.content.trim();
      if (!title || !content) return false;
      const now = new Date().toISOString();
      const next = promptLibrary.map((p) =>
        p.id === id
          ? {
              ...p,
              title,
              description: (input.description ?? "").trim(),
              tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
              content,
              updatedAt: now,
            }
          : p,
      );
      persistPromptLibrary(next);
      notify(`Updated prompt "${title}"`);
      return true;
    },
    [notify, persistPromptLibrary, promptLibrary],
  );

  const deletePromptTemplate = useCallback(
    (id: string) => {
      persistPromptLibrary(promptLibrary.filter((p) => p.id !== id));
      notify("Deleted prompt template");
    },
    [notify, persistPromptLibrary, promptLibrary],
  );

  const searchConversations = useCallback(
    (query: string): Array<{ conversation: Conversation; snippet?: string; score: number }> => {
      const q = query.trim().toLowerCase();
      if (!q) {
        return [...conversations]
          .sort((a, b) => Number(b.pinned) - Number(a.pinned))
          .map((conversation) => ({ conversation, score: 1 }));
      }
      const results: Array<{ conversation: Conversation; snippet?: string; score: number }> = [];
      for (const conv of conversations) {
        const titleHit = conv.title.toLowerCase().includes(q);
        let bestScore = titleHit ? 2.0 : hybridSemanticScore(q, conv.title);
        let bestSnippet: string | undefined;

        const convMsgs = messages.filter((m) => m.conversationId === conv.id);
        for (const msg of convMsgs) {
          const text = msg.parts
            .filter((p) => p.type === "text")
            .map((p) => p.text)
            .join(" ");
          if (!text) continue;
          const lower = text.toLowerCase();
          const idx = lower.indexOf(q);
          if (idx > -1) {
            bestScore = Math.max(bestScore, 1.8);
            bestSnippet = text.slice(Math.max(0, idx - 24), idx + 70);
          } else {
            const sem = hybridSemanticScore(q, text);
            if (sem >= 0.25 && sem > bestScore) {
              bestScore = sem;
              bestSnippet = text.slice(0, 80);
            }
          }
        }
        if (titleHit || bestScore >= 0.25) {
          results.push({ conversation: conv, snippet: bestSnippet, score: bestScore });
        }
      }
      return results.sort((a, b) => {
        if (a.conversation.pinned !== b.conversation.pinned) {
          return Number(b.conversation.pinned) - Number(a.conversation.pinned);
        }
        return b.score - a.score;
      });
    },
    [conversations, messages],
  );

  const runArenaComparison = useCallback(
    async (
      promptText: string,
      extraParts: NeutralMessagePart[] = [],
      explicitModelIds?: string[],
      disabledContextIds?: ReadonlySet<string>,
    ) => {
      const targetIds = (explicitModelIds ?? arenaSelectedModelIds).filter(Boolean);
      if (targetIds.length < 2) {
        notify("Select at least 2 models to compare in Arena mode.");
        return;
      }
      if (!promptText.trim() && extraParts.length === 0) return;

      const now = new Date().toISOString();
      let targetConv = activeConversation;
      let existingConvMsgs = activeMessages;
      if (!targetConv) {
        targetConv = {
          id: `conv-${Date.now()}`,
          title: promptText.trim().slice(0, 44) || "Arena Comparison",
          createdAt: now,
          updatedAt: now,
          mode: "smart",
          selectedProviderId: selectedModel.providerId,
          selectedModelId: selectedModel.id,
          pinned: false,
          retentionDays: profile?.defaultRetentionDays ?? 3,
          ...(pendingProjectId ? { projectId: pendingProjectId } : {}),
        };
        setConversations((prev) => [targetConv!, ...prev]);
        setActiveConversationId(targetConv.id);
        setPendingProjectId(null);
        void persistedStore.saveConversation(targetConv);
        existingConvMsgs = [];
      }

      const userParts: NeutralMessagePart[] = [];
      if (promptText.trim()) userParts.push({ type: "text", text: promptText.trim() });
      userParts.push(...extraParts);

      const userMsg: NeutralMessage = {
        id: `msg-${Date.now()}`,
        conversationId: targetConv.id,
        role: "user",
        parts: userParts,
        createdAt: now,
      };
      const nextHistory = [...existingConvMsgs, userMsg];
      setMessages((prev) => [...prev, userMsg]);
      void persistedStore.saveMessage(userMsg);

      const chosenModels = targetIds
        .map((id) => models.find((m) => m.id === id))
        .filter((m): m is ModelInfo => Boolean(m));

      setArenaComparison({
        prompt: promptText.trim(),
        conversationId: targetConv.id,
        results: chosenModels.map((m) => ({
          modelId: m.id,
          modelName: m.displayName,
          providerId: m.providerId,
          connectionLabel: m.providerId,
          text: "",
          status: "streaming",
        })),
      });

      const activeProj = targetConv.projectId
        ? (memoryDataRef.current.projects.find((p) => p.id === targetConv!.projectId) ?? null)
        : null;
      const activeSum =
        memoryDataRef.current.summaries.find((s) => s.conversationId === targetConv!.id) ?? null;

      await Promise.all(
        chosenModels.map(async (model) => {
          let acc = "";
          let usedTokens = 0;
          let connLabel = model.providerId;
          try {
            const ctxPkg = assembleProviderContext({
              prompt: promptText.trim(),
              conversation: targetConv!,
              history: nextHistory,
              targetModel: model,
              project: activeProj,
              memories: memoryDataRef.current.memories,
              files: memoryDataRef.current.fileReferences,
              summary: activeSum,
              settings,
              personaPrompt: activePersona.systemPrompt || null,
              disabledContextIds,
            });

            for await (const evt of executeRoutedStream({
              mode: "manual",
              manualModelId: model.id,
              allowManualFallback: false,
              messages: ctxPkg.preparedMessages,
              models,
              connections: connectionsRef.current,
              adapters,
              getSecret: (ref) => vault.getSecret(ref),
              requestTimeoutMs: settings.requestTimeoutMs ?? 60000,
            })) {
              if (evt.type === "route-selected") {
                connLabel = evt.candidate.connection.label;
              } else if (evt.type === "text-delta") {
                acc += evt.textDelta;
                const snap = acc;
                setArenaComparison((prev) =>
                  prev
                    ? {
                        ...prev,
                        results: prev.results.map((r) =>
                          r.modelId === model.id
                            ? { ...r, text: snap, connectionLabel: connLabel }
                            : r,
                        ),
                      }
                    : null,
                );
              } else if (evt.type === "done") {
                usedTokens = evt.totalTokens ?? 0;
              } else if (evt.type === "error") {
                setArenaComparison((prev) =>
                  prev
                    ? {
                        ...prev,
                        results: prev.results.map((r) =>
                          r.modelId === model.id
                            ? { ...r, status: "error", error: evt.errorMessage, text: acc }
                            : r,
                        ),
                      }
                    : null,
                );
                return;
              }
            }

            setArenaComparison((prev) =>
              prev
                ? {
                    ...prev,
                    results: prev.results.map((r) =>
                      r.modelId === model.id
                        ? {
                            ...r,
                            status: "done",
                            text: acc || "(No output)",
                            tokens: usedTokens,
                            connectionLabel: connLabel,
                          }
                        : r,
                    ),
                  }
                : null,
            );
          } catch (err) {
            setArenaComparison((prev) =>
              prev
                ? {
                    ...prev,
                    results: prev.results.map((r) =>
                      r.modelId === model.id
                        ? {
                            ...r,
                            status: "error",
                            error: err instanceof Error ? err.message : "Compare request failed",
                          }
                        : r,
                    ),
                  }
                : null,
            );
          }
        }),
      );
    },
    [
      activeConversation,
      activeMessages,
      activePersona.systemPrompt,
      adapters,
      arenaSelectedModelIds,
      models,
      notify,
      persistedStore,
      profile?.defaultRetentionDays,
      selectedModel,
      settings,
      vault,
    ],
  );

  const acceptArenaResult = useCallback(
    (modelId: string) => {
      if (!arenaComparison) return;
      const picked = arenaComparison.results.find((r) => r.modelId === modelId);
      if (!picked || !picked.text.trim()) return;
      const msg: NeutralMessage = {
        id: `msg-${Date.now()}`,
        conversationId: arenaComparison.conversationId,
        role: "assistant",
        providerId: picked.providerId,
        modelId: picked.modelId,
        connectionLabel: picked.connectionLabel,
        parts: [{ type: "text", text: picked.text }],
        createdAt: new Date().toISOString(),
        routingReason: "Selected from Arena side-by-side comparison",
      };
      setMessages((prev) => [...prev, msg]);
      void persistedStore.saveMessage(msg);
      setArenaComparison(null);
      notify(`Saved ${picked.modelName} reply to conversation`);
    },
    [arenaComparison, notify, persistedStore],
  );

  const dismissArenaComparison = useCallback(() => {
    setArenaComparison(null);
    setCouncilSynthesis(null);
  }, []);

  const runSinglePromptText = useCallback(
    async (opts: {
      promptText: string;
      systemPrompt?: string;
      modelId?: string;
      signal?: AbortSignal;
      onDelta?: (accumulatedText: string, connectionLabel: string) => void;
    }): Promise<{
      ok: boolean;
      text: string;
      tokens: number;
      modelId: string;
      modelName: string;
      providerId: string;
      connectionLabel: string;
      error?: string;
    }> => {
      const targetModel =
        (opts.modelId ? models.find((m) => m.id === opts.modelId) : null) ?? selectedModel;
      const messagesPayload: NeutralMessage[] = [];
      if (opts.systemPrompt?.trim()) {
        messagesPayload.push({
          id: `sys-${Date.now()}`,
          conversationId: "aux-runner",
          role: "system",
          createdAt: new Date().toISOString(),
          parts: [{ type: "text", text: opts.systemPrompt.trim() }],
        });
      }
      messagesPayload.push({
        id: `usr-${Date.now()}`,
        conversationId: "aux-runner",
        role: "user",
        createdAt: new Date().toISOString(),
        parts: [{ type: "text", text: opts.promptText }],
      });

      let acc = "";
      let tokens = 0;
      let connLabel = targetModel.providerId;
      let chosenConnId = "unknown";
      let errMessage: string | undefined;
      const startMs = Date.now();

      try {
        for await (const evt of executeRoutedStream({
          mode: "manual",
          manualModelId: targetModel.id,
          allowManualFallback: Boolean(settings.automaticFailover),
          messages: messagesPayload,
          models,
          connections: connectionsRef.current,
          adapters,
          getSecret: (ref) => vault.getSecret(ref),
          requestTimeoutMs: settings.requestTimeoutMs ?? 60000,
          signal: opts.signal,
        })) {
          if (evt.type === "route-selected") {
            connLabel = evt.candidate.connection.label;
            chosenConnId = evt.candidate.connection.id;
          } else if (evt.type === "text-delta") {
            acc += evt.textDelta;
            opts.onDelta?.(acc, connLabel);
          } else if (evt.type === "done") {
            tokens = evt.totalTokens ?? 0;
          } else if (evt.type === "error") {
            errMessage = evt.errorMessage;
          }
        }
      } catch (err) {
        errMessage = err instanceof Error ? err.message : "Model execution failed";
      }

      if (settings.trackRequests !== false && chosenConnId !== "unknown") {
        const evt: UsageEvent = {
          id: `evt-aux-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          connectionId: chosenConnId,
          providerId: targetModel.providerId,
          modelId: targetModel.id,
          promptTokens: null,
          completionTokens: null,
          totalTokens: settings.trackTokens === false ? 0 : tokens,
          tokenSource: tokens > 0 ? "provider-reported" : "estimated",
          requestCount: 1,
          latencyMs: Math.max(0, Date.now() - startMs),
          status: errMessage ? "error" : "success",
          errorMessage: errMessage ?? null,
        };
        setUsageEvents((prev) => {
          const next = [evt, ...prev];
          void persistedStore.recordUsageEvent(evt);
          return next;
        });
      }

      return {
        ok: !errMessage,
        text: acc.trim(),
        tokens,
        modelId: targetModel.id,
        modelName: targetModel.displayName,
        providerId: targetModel.providerId,
        connectionLabel: connLabel,
        ...(errMessage ? { error: errMessage } : {}),
      };
    },
    [
      adapters,
      models,
      persistedStore,
      selectedModel,
      settings.automaticFailover,
      settings.requestTimeoutMs,
      settings.trackRequests,
      settings.trackTokens,
      vault,
    ],
  );

  const runCouncilSynthesis = useCallback(
    async (evaluatorModelId?: string) => {
      if (!arenaComparison) return;
      const completed = arenaComparison.results.filter(
        (r) => r.status === "done" && r.text.trim().length > 0,
      );
      if (completed.length < 2) {
        notify("Need at least 2 completed model answers to synthesize an AI Council verdict.");
        return;
      }
      const evaluator =
        (evaluatorModelId ? models.find((m) => m.id === evaluatorModelId) : null) ?? selectedModel;

      setCouncilSynthesis({
        status: "streaming",
        evaluatorModelId: evaluator.id,
        evaluatorModelName: evaluator.displayName,
        connectionLabel: evaluator.providerId,
        text: "",
        tokens: 0,
      });

      const candidatesBlock = completed
        .map((c, idx) => `### Candidate ${idx + 1}: ${c.modelName} (${c.providerId})\n${c.text}`)
        .join("\n\n---\n\n");

      const synthPrompt = `You are the Evaluator in an AI Council reviewing multiple model responses to the user prompt below.\n\nUser Prompt:\n${arenaComparison.prompt}\n\n${candidatesBlock}\n\nProvide a structured synthesis with:\n1. **Consensus** — points where the models agree.\n2. **Key Differences & Tradeoffs** — meaningful disagreements or omissions, citing models by name.\n3. **Recommended Final Answer** — a clear, unified response combining the strongest insights.`;

      const res = await runSinglePromptText({
        promptText: synthPrompt,
        modelId: evaluator.id,
        onDelta: (acc, connLabel) => {
          setCouncilSynthesis((prev) =>
            prev ? { ...prev, text: acc, connectionLabel: connLabel } : null,
          );
        },
      });

      setCouncilSynthesis({
        status: res.ok ? "done" : "error",
        evaluatorModelId: res.modelId,
        evaluatorModelName: res.modelName,
        connectionLabel: res.connectionLabel,
        text: res.text || "(No synthesis output)",
        tokens: res.tokens,
        error: res.error,
      });
    },
    [arenaComparison, models, notify, runSinglePromptText, selectedModel],
  );

  const acceptCouncilSynthesis = useCallback(() => {
    if (!arenaComparison || !councilSynthesis?.text.trim()) return;
    const evaluator = models.find((m) => m.id === councilSynthesis.evaluatorModelId);
    const msg: NeutralMessage = {
      id: `msg-${Date.now()}`,
      conversationId: arenaComparison.conversationId,
      role: "assistant",
      providerId: evaluator?.providerId ?? selectedModel.providerId,
      modelId: councilSynthesis.evaluatorModelId,
      connectionLabel: councilSynthesis.connectionLabel,
      parts: [{ type: "text", text: councilSynthesis.text }],
      createdAt: new Date().toISOString(),
      routingReason: `AI Council synthesis (${arenaComparison.results.length} models evaluated)`,
    };
    setMessages((prev) => [...prev, msg]);
    void persistedStore.saveMessage(msg);
    setArenaComparison(null);
    setCouncilSynthesis(null);
    notify("Saved AI Council synthesis to conversation");
  }, [arenaComparison, councilSynthesis, models, notify, persistedStore, selectedModel.providerId]);

  const dismissCouncilSynthesis = useCallback(() => {
    setCouncilSynthesis(null);
  }, []);

  const stopAiDebate = useCallback(() => {
    debateAbortRef.current?.abort();
    debateAbortRef.current = null;
    setDebateState((prev) => (prev ? { ...prev, status: "stopped" } : null));
  }, []);

  const dismissDebate = useCallback(() => {
    debateAbortRef.current?.abort();
    debateAbortRef.current = null;
    setDebateState(null);
  }, []);

  const runAiDebate = useCallback(
    async (opts: { topic: string; modelIds: string[]; maxRounds: number }) => {
      const topic = opts.topic.trim();
      const chosen = opts.modelIds
        .map((id) => models.find((m) => m.id === id))
        .filter((m): m is ModelInfo => Boolean(m && !m.imageGeneration))
        .slice(0, 2);
      if (!topic || chosen.length < 2) {
        notify("Select 2 models and enter a topic to start an AI Debate.");
        return;
      }
      const rounds = Math.min(3, Math.max(2, Math.round(opts.maxRounds || 2)));

      debateAbortRef.current?.abort();
      const controller = new AbortController();
      debateAbortRef.current = controller;

      let convId = activeConversation?.id;
      if (!convId) {
        const now = new Date().toISOString();
        const newConv: Conversation = {
          id: `conv-${Date.now()}`,
          title: `Debate: ${topic.slice(0, 40)}`,
          createdAt: now,
          updatedAt: now,
          mode: settings.defaultMode,
          selectedProviderId: selectedModel.providerId,
          selectedModelId: selectedModel.id,
          pinned: false,
          retentionDays: profile?.defaultRetentionDays ?? 3,
          ...(pendingProjectId ? { projectId: pendingProjectId } : {}),
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(newConv.id);
        setPendingProjectId(null);
        void persistedStore.saveConversation(newConv);
        convId = newConv.id;
      }

      const initialUserMsg: NeutralMessage = {
        id: `msg-${Date.now()}-debate-topic`,
        conversationId: convId,
        role: "user",
        parts: [{ type: "text", text: `[Debate Topic] ${topic}` }],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, initialUserMsg]);
      void persistedStore.saveMessage(initialUserMsg);

      setDebateState({
        topic,
        conversationId: convId,
        maxRounds: rounds,
        currentRound: 1,
        status: "running",
        turns: [],
      });

      let transcriptSoFar = "";
      for (let round = 1; round <= rounds; round += 1) {
        if (controller.signal.aborted) break;
        setDebateState((prev) => (prev ? { ...prev, currentRound: round } : null));

        for (let speakerIdx = 0; speakerIdx < chosen.length; speakerIdx += 1) {
          if (controller.signal.aborted) break;
          const model = chosen[speakerIdx]!;
          const turnIdx = (round - 1) * chosen.length + speakerIdx;

          const newTurn: DebateTurn = {
            round,
            speakerIndex: speakerIdx,
            modelId: model.id,
            modelName: model.displayName,
            providerId: model.providerId,
            connectionLabel: model.providerId,
            text: "",
            status: "streaming",
            tokens: 0,
          };

          setDebateState((prev) => (prev ? { ...prev, turns: [...prev.turns, newTurn] } : null));

          const roleInstruction =
            round === 1 && speakerIdx === 0
              ? `Present a clear opening argument and practical analysis on: "${topic}". Be concise and specific.`
              : `Debate Round ${round}/${rounds} on "${topic}". Prior discussion:\n${transcriptSoFar}\n\nRespond directly to the strongest points and flaws above from your perspective.`;

          const res = await runSinglePromptText({
            promptText: roleInstruction,
            modelId: model.id,
            signal: controller.signal,
            onDelta: (acc, connLabel) => {
              setDebateState((prev) =>
                prev
                  ? {
                      ...prev,
                      turns: prev.turns.map((t, idx) =>
                        idx === turnIdx ? { ...t, text: acc, connectionLabel: connLabel } : t,
                      ),
                    }
                  : null,
              );
            },
          });

          setDebateState((prev) =>
            prev
              ? {
                  ...prev,
                  turns: prev.turns.map((t, idx) =>
                    idx === turnIdx
                      ? {
                          ...t,
                          text: res.text || t.text,
                          connectionLabel: res.connectionLabel,
                          tokens: res.tokens,
                          status: res.ok ? "done" : "error",
                          error: res.error,
                        }
                      : t,
                  ),
                }
              : null,
          );

          if (!res.ok) {
            if (!controller.signal.aborted) {
              setDebateState((prev) => (prev ? { ...prev, status: "error" } : null));
            }
            debateAbortRef.current = null;
            return;
          }
          transcriptSoFar += `\n\n[Round ${round} - ${model.displayName}]: ${res.text}`;
        }
      }

      if (!controller.signal.aborted) {
        setDebateState((prev) => (prev ? { ...prev, status: "done" } : null));
      }
      debateAbortRef.current = null;
    },
    [
      activeConversation?.id,
      models,
      notify,
      persistedStore,
      profile?.defaultRetentionDays,
      runSinglePromptText,
      selectedModel.id,
      selectedModel.providerId,
      settings.defaultMode,
    ],
  );

  const acceptDebateSummary = useCallback(() => {
    if (!debateState || debateState.turns.length === 0) return;
    const body = debateState.turns
      .map(
        (t) =>
          `### Round ${t.round} · ${t.modelName}\n${t.text || (t.error ? `Error: ${t.error}` : "")}`,
      )
      .join("\n\n---\n\n");
    const msg: NeutralMessage = {
      id: `msg-${Date.now()}`,
      conversationId: debateState.conversationId,
      role: "assistant",
      providerId: debateState.turns[0]?.providerId ?? selectedModel.providerId,
      modelId: debateState.turns[0]?.modelId ?? selectedModel.id,
      connectionLabel: "AI Debate",
      parts: [{ type: "text", text: `## Debate: ${debateState.topic}\n\n${body}` }],
      createdAt: new Date().toISOString(),
      routingReason: `Bounded ${debateState.maxRounds}-round debate (${debateState.turns.length} turns)`,
    };
    setMessages((prev) => [...prev, msg]);
    void persistedStore.saveMessage(msg);
    setDebateState(null);
    notify("Saved AI Debate transcript to conversation");
  }, [debateState, notify, persistedStore, selectedModel.id, selectedModel.providerId]);

  const runModelBenchmark = useCallback(
    async (promptText: string, modelIds: string[]) => {
      const trimmed = promptText.trim();
      if (!trimmed || modelIds.length === 0) return;
      setBenchmarkRunning(true);

      const sessionId = `bench-${Date.now()}`;
      const createdAt = new Date().toISOString();
      const results: BenchmarkRunResult[] = [];

      try {
        for (const modelId of modelIds.slice(0, 6)) {
          const model = models.find((m) => m.id === modelId);
          if (!model) continue;

          const adapter = adapters.get(model.providerId);
          const conn = selectEligibleConnections(connectionsRef.current, model.providerId)[0];
          const providerMeta = getProviderMetadata(model.providerId);
          const requiresKey = providerMeta?.requiresKey ?? true;

          if (!adapter || !conn) {
            results.push({
              modelId: model.id,
              modelDisplayName: model.displayName,
              providerId: model.providerId,
              providerModelId: model.providerModelId,
              connectionLabel: conn?.label ?? null,
              status: "error",
              ttftMs: null,
              totalMs: 0,
              promptTokens: null,
              completionTokens: null,
              totalTokens: null,
              outputPreview: "",
              errorMessage: !adapter
                ? `No adapter registered for ${model.providerId}.`
                : `No healthy enabled connection for ${model.providerId}.`,
            });
            continue;
          }

          const secret = await vault.getSecret(conn.secureCredentialReference);
          if (secret === null || (requiresKey && !secret.trim())) {
            results.push({
              modelId: model.id,
              modelDisplayName: model.displayName,
              providerId: model.providerId,
              providerModelId: model.providerModelId,
              connectionLabel: conn.label,
              status: "error",
              ttftMs: null,
              totalMs: 0,
              promptTokens: null,
              completionTokens: null,
              totalTokens: null,
              outputPreview: "",
              errorMessage: `Missing stored credential for ${conn.label}.`,
            });
            continue;
          }

          const startMs = performance.now();
          let ttftMs: number | null = null;
          let accText = "";
          let promptTokens: number | null = null;
          let completionTokens: number | null = null;
          let totalTokens: number | null = null;
          let errMsg: string | undefined;

          try {
            const msg: NeutralMessage = {
              id: `bench-msg-${Date.now()}`,
              conversationId: sessionId,
              role: "user",
              createdAt: new Date().toISOString(),
              parts: [{ type: "text", text: trimmed }],
            };

            for await (const chunk of adapter.generate(
              {
                modelId: model.providerModelId,
                messages: [msg],
                customBaseUrl: conn.customBaseUrl,
              },
              secret,
            )) {
              if (chunk.type === "text-delta" && chunk.textDelta) {
                if (ttftMs === null) {
                  ttftMs = Math.round(performance.now() - startMs);
                }
                accText += chunk.textDelta;
              } else if (chunk.type === "done") {
                promptTokens = typeof chunk.promptTokens === "number" ? chunk.promptTokens : null;
                completionTokens =
                  typeof chunk.completionTokens === "number" ? chunk.completionTokens : null;
                totalTokens = typeof chunk.totalTokens === "number" ? chunk.totalTokens : null;
              } else if (chunk.type === "error") {
                errMsg = chunk.errorMessage ?? "Provider returned an error.";
              }
            }

            const totalMs = Math.round(performance.now() - startMs);
            const ok = !errMsg && accText.trim().length > 0;

            if (settings.trackRequests !== false) {
              const evt: UsageEvent = {
                id: `evt-bench-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                timestamp: new Date().toISOString(),
                connectionId: conn.id,
                providerId: model.providerId,
                modelId: model.id,
                promptTokens: settings.trackTokens === false ? 0 : promptTokens,
                completionTokens: settings.trackTokens === false ? 0 : completionTokens,
                totalTokens: settings.trackTokens === false ? 0 : totalTokens,
                tokenSource: totalTokens !== null ? "provider-reported" : "estimated",
                requestCount: 1,
                latencyMs: totalMs,
                status: ok ? "success" : "error",
                errorMessage: errMsg ?? null,
              };
              setUsageEvents((prev) => {
                const next = [evt, ...prev];
                void persistedStore.recordUsageEvent(evt);
                return next;
              });
            }

            results.push({
              modelId: model.id,
              modelDisplayName: model.displayName,
              providerId: model.providerId,
              providerModelId: model.providerModelId,
              connectionLabel: conn.label,
              status: ok ? "success" : "error",
              ttftMs,
              totalMs,
              promptTokens,
              completionTokens,
              totalTokens,
              outputPreview: accText.trim(),
              ...(errMsg ? { errorMessage: errMsg } : {}),
            });
          } catch (err) {
            results.push({
              modelId: model.id,
              modelDisplayName: model.displayName,
              providerId: model.providerId,
              providerModelId: model.providerModelId,
              connectionLabel: conn.label,
              status: "error",
              ttftMs,
              totalMs: Math.round(performance.now() - startMs),
              promptTokens: null,
              completionTokens: null,
              totalTokens: null,
              outputPreview: accText.trim(),
              errorMessage: err instanceof Error ? err.message : "Benchmark call failed.",
            });
          }
        }

        const nextSession: BenchmarkSession = {
          id: sessionId,
          createdAt,
          prompt: trimmed,
          results,
        };
        setBenchmarkSessions((prev) => {
          const next = [nextSession, ...prev].slice(0, 30);
          try {
            localStorage.setItem("stdquora.benchmarks.v1", JSON.stringify(next));
          } catch {
            // Ignore localStorage quota failure
          }
          return next;
        });
        notify(`Benchmark finished (${results.length} models tested).`);
      } finally {
        setBenchmarkRunning(false);
      }
    },
    [adapters, models, notify, persistedStore, settings.trackRequests, settings.trackTokens, vault],
  );

  const clearBenchmarkHistory = useCallback(() => {
    setBenchmarkSessions([]);
    try {
      localStorage.removeItem("stdquora.benchmarks.v1");
    } catch {
      // Ignore storage error
    }
    notify("Cleared Performance Lab history");
  }, [notify]);

  const previewOutgoingContext = useCallback(
    (
      promptText: string,
      disabledContextIds?: ReadonlySet<string>,
    ): AssembledContextPackage | null => {
      if (!activeConversation && memoryDataRef.current.memories.length === 0) return null;
      const conv: Conversation = activeConversation ?? {
        id: "draft",
        title: "New chat",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        mode: settings.defaultMode,
        pinned: false,
      };
      const proj = conv.projectId
        ? (memoryDataRef.current.projects.find((p) => p.id === conv.projectId) ?? null)
        : null;
      const sum = memoryDataRef.current.summaries.find((s) => s.conversationId === conv.id) ?? null;
      return assembleProviderContext({
        prompt: promptText,
        conversation: conv,
        history: activeMessages,
        targetModel: selectedModel,
        project: proj,
        memories: memoryDataRef.current.memories,
        files: memoryDataRef.current.fileReferences,
        summary: sum,
        settings,
        personaPrompt: activePersona.systemPrompt || null,
        disabledContextIds,
      });
    },
    [activeConversation, activeMessages, activePersona.systemPrompt, selectedModel, settings],
  );

  const createDatabaseSnapshot = useCallback(async () => {
    if (!persistedStore.createDatabaseBackup) {
      notify("SQLite snapshots are only available in the Windows desktop app.");
      return null;
    }
    const path = await persistedStore.createDatabaseBackup("manual");
    if (path) notify("Saved SQLite backup snapshot");
    return path;
  }, [notify, persistedStore]);

  const getSqliteDiagnostics = useCallback(async () => {
    if (!persistedStore.getSqliteDiagnostics) return null;
    return persistedStore.getSqliteDiagnostics();
  }, [persistedStore]);

  useEffect(() => {
    if (!settings.autoRefreshUsage) return;
    const intervalMs = Math.max(60, settings.usageRefreshIntervalSec ?? 300) * 1000;
    const id = setInterval(() => {
      if (connectionsRef.current.some((c) => c.enabled)) {
        void refreshConnectionsHealth();
      }
    }, intervalMs);
    return () => clearInterval(id);
  }, [refreshConnectionsHealth, settings.autoRefreshUsage, settings.usageRefreshIntervalSec]);

  const needsNameOnboarding = profileLoaded && !profile?.displayName;

  return {
    vaultKind: vault.kind,
    vaultHardwareBacked: vault.hardwareBacked,
    hasAnyConfiguredKey,
    hasEmbeddedVault: Boolean(EMBEDDED_ENCRYPTED_VAULT_JSON),
    profile,
    profileLoaded,
    needsNameOnboarding,
    activeSection,
    setActiveSection,
    settings,
    updateSettings,
    resetPreferences,
    theme: settings.theme,
    setTheme,
    reducedMotion: settings.reducedMotion,
    setReducedMotion,
    sidebarWidth: settings.sidebarWidth ?? 256,
    setSidebarWidth,
    qualityPriority: settings.qualityPriority,
    setQualityPriority,
    defaultMode: settings.defaultMode,
    setDefaultMode,
    allowManualFallback: settings.allowManualFallback,
    setAllowManualFallback,
    conversations,
    activeConversation,
    activeConversationId,
    setActiveConversationId,
    messages,
    activeMessages,
    models,
    selectedModel,
    connections,
    usageEvents,
    localLimits,
    documents,
    isStreaming,
    healthRefreshing,
    compatPrompt,
    closeCompatPrompt: () => setCompatPrompt((p) => ({ ...p, open: false })),
    toastMessage,
    notify,
    createNewChat,
    setConversationMode,
    setConversationRetention,
    switchModelMidChat,
    sendMockMessage,
    stopStreaming,
    regenerateWithModel,
    editUserPrompt,
    togglePinConversation,
    renameConversation,
    deleteConversation,
    clearAllConversations,
    saveExportedDocument,
    validateKey,
    addConnection,
    setDefaultConnection,
    previewKeyImport,
    commitKeyImport,
    exportEncryptedBackup,
    importEncryptedBackup,
    updateConnectionDetails,
    moveConnectionPriority,
    toggleConnection,
    deleteConnection,
    testConnection,
    refreshConnectionsHealth,
    cleanDuplicateAndCorruptConnections,
    refreshGeminiModels: () => refreshModelsForProvider("google-gemini"),
    refreshModelsForProvider,
    saveLocalProfileName,
    createWorkspaceBackup,
    previewWorkspaceBackup,
    restoreWorkspaceBackup,
    importFullWorkspaceBackup,
    addLocalDocumentFile,
    saveLocalAllowance,
    resetLocalEstimates,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    openLogs,
    getDiagnostics,
    getLoginItemSettings,
    setLoginItemSettings,
    memoryData,
    createProject,
    updateProject,
    deleteProject,
    pendingProjectId,
    setPendingProjectId,
    setConversationProject,
    addProjectTimelineEvent,
    indexProjectFile,
    removeProjectFileReference,
    addManualMemory,
    updateMemoryRecord,
    toggleMemoryStatus,
    deleteMemoryRecord,
    clearMemoriesByScope,
    exportMemoryJson,
    importMemoryJson,
    previewOutgoingContext,
    createDatabaseSnapshot,
    getSqliteDiagnostics,
    allPersonas,
    activePersona,
    setConversationPersona,
    addCustomPersona,
    updateCustomPersona,
    duplicatePersona,
    deleteCustomPersona,
    promptLibrary,
    addPromptTemplate,
    updatePromptTemplate,
    deletePromptTemplate,
    searchConversations,
    arenaModeEnabled,
    setArenaModeEnabled,
    arenaSelectedModelIds,
    setArenaSelectedModelIds,
    arenaComparison,
    runArenaComparison,
    acceptArenaResult,
    dismissArenaComparison,
    councilSynthesis,
    runCouncilSynthesis,
    acceptCouncilSynthesis,
    dismissCouncilSynthesis,
    debateState,
    runAiDebate,
    stopAiDebate,
    acceptDebateSummary,
    dismissDebate,
    runSinglePromptText,
    benchmarkRunning,
    benchmarkSessions,
    runModelBenchmark,
    clearBenchmarkHistory,
    hasDesktopWindowControls: Boolean(getDesktopBridge()?.winClose),
    winMinimize: () => void getDesktopBridge()?.winMinimize?.(),
    winMaximize: () => getDesktopBridge()?.winMaximize?.() ?? Promise.resolve(false),
    winClose: () => void getDesktopBridge()?.winClose?.(),
    openMainWindow: () => void getDesktopBridge()?.openMainWindow?.(),
  };
}

export type WorkspaceStore = ReturnType<typeof useWorkspaceStore>;
