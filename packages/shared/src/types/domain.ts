import { z } from "zod";

export const ModelCapabilitySchema = z.enum([
  "text",
  "reasoning",
  "coding",
  "vision",
  "image-generation",
  "document",
  "embedding",
  "audio",
]);
export type ModelCapability = z.infer<typeof ModelCapabilitySchema>;

export const AiModeSchema = z.enum(["manual", "auto", "smart", "low"]);
export type AiMode = z.infer<typeof AiModeSchema>;

export const ConnectionStatusSchema = z.enum([
  "healthy",
  "invalid-key",
  "auth-failed",
  "rate-limited",
  "quota-exhausted",
  "temporarily-unavailable",
  "network-error",
  "disabled",
  "unknown",
]);
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;

export const OwnerScopeSchema = z.enum(["local-user", "gateway-shared"]);
export type OwnerScope = z.infer<typeof OwnerScopeSchema>;

export const AttachmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  kind: z.enum(["image", "document", "text"]),
  extractedText: z.string().optional(),
  pageCount: z.number().int().positive().optional(),
});
export type Attachment = z.infer<typeof AttachmentSchema>;

export const NeutralMessagePartSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("image"),
    attachmentId: z.string().min(1),
    mimeType: z.string().min(1),
    dataRef: z.string().min(1),
    fileName: z.string().optional(),
    sizeBytes: z.number().nonnegative().optional(),
    generated: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("document"),
    attachmentId: z.string().min(1),
    title: z.string().min(1),
    extractedText: z.string(),
    pageCount: z.number().int().positive().optional(),
    sizeBytes: z.number().nonnegative().optional(),
    extractionWarning: z.string().optional(),
  }),
]);
export type NeutralMessagePart = z.infer<typeof NeutralMessagePartSchema>;

/**
 * Provider-neutral chat message format.
 * Adapters convert this representation to provider-specific request payloads so users
 * can switch providers/models mid-conversation or regenerate any reply with another model.
 */
export const NeutralMessageSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  role: z.enum(["system", "user", "assistant"]),
  parts: z.array(NeutralMessagePartSchema).min(1),
  createdAt: z.string().datetime(),
  providerId: z.string().optional(),
  modelId: z.string().optional(),
  connectionLabel: z.string().optional(),
  routingReason: z.string().nullable().optional(),
  fallbackReason: z.string().nullable().optional(),
  usageEventId: z.string().optional(),
  regeneratedFromMessageId: z.string().optional(),
  retrievedMemoryIds: z.array(z.string()).optional(),
  contextTokensUsed: z.number().int().nonnegative().nullable().optional(),
});
export type NeutralMessage = z.infer<typeof NeutralMessageSchema>;

export const ConversationSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().nullable().optional(),
  personaId: z.string().nullable().optional(),
  title: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  mode: AiModeSchema,
  selectedProviderId: z.string().nullable().optional(),
  selectedModelId: z.string().nullable().optional(),
  pinned: z.boolean().default(false),
  retentionDays: z.number().int().positive().nullable().optional(),
});
export type Conversation = z.infer<typeof ConversationSchema>;

export const ProviderReportedQuotaSchema = z.object({
  source: z.enum(["provider-api", "response-headers", "unavailable"]),
  used: z.number().nonnegative().nullable().optional(),
  remaining: z.number().nonnegative().nullable().optional(),
  total: z.number().positive().nullable().optional(),
  unit: z.enum(["requests", "tokens", "credits", "mixed"]).optional(),
  resetAt: z.string().nullable().optional(),
  note: z.string().optional(),
});
export type ProviderReportedQuota = z.infer<typeof ProviderReportedQuotaSchema>;

export const ProviderConnectionSchema = z.object({
  id: z.string().min(1),
  providerId: z.string().min(1),
  ownerScope: OwnerScopeSchema,
  label: z.string().min(1),
  accountIdentity: z.string().optional(),
  projectLabel: z.string().optional(),
  projectId: z.string().optional(),
  customBaseUrl: z.string().optional(),
  associatedModelIds: z.array(z.string()).optional(),
  secureCredentialReference: z.string().min(1),
  maskedSuffix: z.string().min(1),
  keyFingerprint: z.string().optional(),
  isDefault: z.boolean().default(false),
  enabled: z.boolean(),
  priority: z.number().int().nonnegative(),
  status: ConnectionStatusSchema,
  createdAt: z.string().datetime().optional(),
  lastValidatedAt: z.string().datetime().nullable().optional(),
  lastHealthCheckAt: z.string().datetime().nullable().optional(),
  lastSuccessfulRequestAt: z.string().datetime().nullable().optional(),
  lastFailedRequestAt: z.string().datetime().nullable().optional(),
  lastQuotaRefreshAt: z.string().datetime().nullable().optional(),
  lastErrorCategory: z.string().nullable().optional(),
  lastResponseClassification: z.string().nullable().optional(),
  providerReportedQuota: ProviderReportedQuotaSchema.nullable().optional(),
});
export type ProviderConnection = z.infer<typeof ProviderConnectionSchema>;

export const UserSettingsSchema = z.object({
  // General
  language: z.enum(["en", "hi"]).optional(),
  startupSection: z.enum(["chat", "connections", "usage", "settings"]).optional(),
  restorePreviousSession: z.boolean().optional(),
  confirmBeforeDelete: z.boolean().optional(),
  spellcheck: z.boolean().optional(),

  // Appearance
  theme: z.enum(["dark", "light", "system"]).default("dark"),
  accentColor: z.enum(["emerald", "cyan", "blue", "violet"]).optional(),
  fontSize: z.enum(["sm", "md", "lg"]).optional(),
  density: z.enum(["compact", "comfortable"]).optional(),
  messageWidth: z.enum(["narrow", "standard", "wide"]).optional(),
  reducedMotion: z.boolean().default(false),
  sidebarWidth: z.number().int().min(180).max(400).optional(),

  // Chat
  enterToSend: z.boolean().optional(),
  autoScroll: z.boolean().optional(),
  showTimestamps: z.boolean().optional(),
  showModelInfo: z.boolean().optional(),
  defaultMode: AiModeSchema.default("smart"),
  defaultModelId: z.string().nullable().optional(),
  streamResponses: z.boolean().optional(),
  autoTitleConversations: z.boolean().optional(),

  // Smart Routing
  smartRoutingEnabled: z.boolean().optional(),
  qualityPriority: z.enum(["balanced", "quality", "speed"]).default("balanced"),
  allowManualFallback: z.boolean().default(false),
  automaticFailover: z.boolean().optional(),
  preferredProviders: z.array(z.string()).optional(),
  providerPriority: z.record(z.string(), z.number()).optional(),
  maxRetries: z.number().int().min(0).max(5).optional(),
  requestTimeoutMs: z.number().int().min(5000).max(180000).optional(),
  excludedModelIds: z.array(z.string()).optional(),
  excludedConnectionIds: z.array(z.string()).optional(),

  // Usage & Notifications
  autoRefreshUsage: z.boolean().optional(),
  usageRefreshIntervalSec: z.number().int().min(30).max(3600).optional(),
  usageRetentionDays: z.number().int().min(7).max(365).optional(),
  trackTokens: z.boolean().optional(),
  trackRequests: z.boolean().optional(),
  lowQuotaWarningPct: z.number().int().min(5).max(50).optional(),
  notifyOnQuotaExhaustion: z.boolean().optional(),
  notifyOnConnectionFailure: z.boolean().optional(),

  // Provider-Independent Memory & Context
  memoryEnabled: z.boolean().optional(),
  autoMemoryExtraction: z.boolean().optional(),
  projectMemoryEnabled: z.boolean().optional(),
  autoSummarizationEnabled: z.boolean().optional(),
  memoryContextBudgetTokens: z.number().int().min(300).max(8000).optional(),
  showMemoryUsageBadge: z.boolean().optional(),
  confirmMemoryContextPreview: z.boolean().optional(),

  // Personas / Custom System Prompts
  activePersonaId: z.string().nullable().optional(),
  customPersonas: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        description: z.string().default(""),
        systemPrompt: z.string().min(1),
      }),
    )
    .optional(),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

export interface PersonaPreset {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  isBuiltIn?: boolean;
}

export const UserProfileSchema = z.object({
  displayName: z.string().min(1),
  defaultRetentionDays: z.number().int().positive().default(3),
  adminGatewayUrl: z.string().optional(),
  adminPasswordSalt: z.string().optional(),
  adminPasswordHash: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const ModelInfoSchema = z.object({
  id: z.string().min(1),
  providerId: z.string().min(1),
  providerModelId: z.string().min(1),
  displayName: z.string().min(1),
  capabilities: z.array(ModelCapabilitySchema),
  contextWindow: z.number().int().positive().nullable(),
  maxOutputTokens: z.number().int().positive().nullable(),
  streaming: z.boolean(),
  vision: z.boolean(),
  imageGeneration: z.boolean(),
  toolCalling: z.boolean(),
  structuredOutput: z.boolean(),
  documentationUrl: z.string().url(),
  status: z.enum(["active", "deprecated", "unverified"]),
  verifiedAt: z.string().datetime(),
});
export type ModelInfo = z.infer<typeof ModelInfoSchema>;

export const TokenSourceSchema = z.enum(["provider-reported", "estimated"]);
export type TokenSource = z.infer<typeof TokenSourceSchema>;

export const UsageEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().datetime(),
  connectionId: z.string().min(1),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  promptTokens: z.number().int().nonnegative().nullable(),
  completionTokens: z.number().int().nonnegative().nullable(),
  totalTokens: z.number().int().nonnegative().nullable(),
  tokenSource: TokenSourceSchema,
  requestCount: z.number().int().positive(),
  latencyMs: z.number().int().nonnegative(),
  status: z.enum(["success", "error", "cancelled"]),
  fallbackReason: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  estimatedCost: z.number().nonnegative().nullable().optional(),
});
export type UsageEvent = z.infer<typeof UsageEventSchema>;

export const LocalAllowanceLimitSchema = z.object({
  connectionId: z.string().min(1),
  dailyTokenLimit: z.number().int().positive().nullable(),
  dailyRequestLimit: z.number().int().positive().nullable(),
  updatedAt: z.string().datetime(),
});
export type LocalAllowanceLimit = z.infer<typeof LocalAllowanceLimitSchema>;

// ---------------------------------------------------------------------------
// Provider-Independent AI Memory & Project Context Intelligence Schemas
// ---------------------------------------------------------------------------

export const MemoryScopeSchema = z.enum(["user", "project", "conversation"]);
export type MemoryScope = z.infer<typeof MemoryScopeSchema>;

export const MemoryConfidenceSchema = z.enum(["confirmed", "preference", "assumption", "outdated"]);
export type MemoryConfidence = z.infer<typeof MemoryConfidenceSchema>;

export const MemoryStatusSchema = z.enum(["active", "disabled", "outdated"]);
export type MemoryStatus = z.infer<typeof MemoryStatusSchema>;

export const MemoryCategorySchema = z.enum([
  "preference",
  "requirement",
  "decision",
  "architecture",
  "tech-stack",
  "bug",
  "task",
  "fact",
  "file-note",
]);
export type MemoryCategory = z.infer<typeof MemoryCategorySchema>;

export const MemoryRecordSchema = z.object({
  id: z.string().min(1),
  scope: MemoryScopeSchema,
  projectId: z.string().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  sourceMessageId: z.string().nullable().optional(),
  category: MemoryCategorySchema,
  title: z.string().min(1),
  content: z.string().min(1),
  confidence: MemoryConfidenceSchema,
  importance: z.number().min(1).max(10).default(5),
  status: MemoryStatusSchema.default("active"),
  supersededBy: z.string().nullable().optional(),
  usageCount: z.number().int().nonnegative().default(0),
  lastUsedAt: z.string().datetime().nullable().optional(),
  reason: z.string().default("User context"),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MemoryRecord = z.infer<typeof MemoryRecordSchema>;

export const MemoryVersionSchema = z.object({
  id: z.string().min(1),
  memoryId: z.string().min(1),
  previousContent: z.string(),
  newContent: z.string(),
  changeReason: z.string(),
  createdAt: z.string().datetime(),
});
export type MemoryVersion = z.infer<typeof MemoryVersionSchema>;

export const ProjectWorkspaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  goals: z.string().default(""),
  techStack: z.array(z.string()).default([]),
  architectureDecisions: z.array(z.string()).default([]),
  uiRequirements: z.array(z.string()).default([]),
  importantFeatures: z.array(z.string()).default([]),
  completedFeatures: z.array(z.string()).default([]),
  pendingTasks: z.array(z.string()).default([]),
  knownBugs: z.array(z.string()).default([]),
  currentPhase: z.string().default("Active"),
  futureImprovements: z.array(z.string()).default([]),
  archived: z.boolean().default(false),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProjectWorkspace = z.infer<typeof ProjectWorkspaceSchema>;

export const ProjectTimelineEventTypeSchema = z.enum([
  "project-created",
  "feature-requested",
  "feature-implemented",
  "architecture-changed",
  "bug-discovered",
  "bug-fixed",
  "decision-made",
  "feature-removed",
  "phase-completed",
]);
export type ProjectTimelineEventType = z.infer<typeof ProjectTimelineEventTypeSchema>;

export const ProjectTimelineEventSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  conversationId: z.string().nullable().optional(),
  eventType: ProjectTimelineEventTypeSchema,
  title: z.string().min(1),
  detail: z.string().default(""),
  createdAt: z.string().datetime(),
});
export type ProjectTimelineEvent = z.infer<typeof ProjectTimelineEventSchema>;

export const ProjectFileReferenceSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  fileName: z.string().min(1),
  filePath: z.string().nullable().optional(),
  mimeType: z.string().default("text/plain"),
  sizeBytes: z.number().int().nonnegative().default(0),
  contentHash: z.string().min(1),
  summary: z.string().default(""),
  excerpt: z.string().default(""),
  indexedAt: z.string().datetime(),
});
export type ProjectFileReference = z.infer<typeof ProjectFileReferenceSchema>;

export const ConversationSummarySchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  projectId: z.string().nullable().optional(),
  summaryLevel: z.enum(["recent", "full", "project"]).default("full"),
  summaryText: z.string().min(1),
  decisions: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
  corrections: z.array(z.string()).default([]),
  lastMessageId: z.string().nullable().optional(),
  coveredCount: z.number().int().nonnegative().default(0),
  updatedAt: z.string().datetime(),
});
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;

export const ContextRetrievalLogSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  messageId: z.string().nullable().optional(),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  retrievedMemoryIds: z.array(z.string()).default([]),
  retrievedFileIds: z.array(z.string()).default([]),
  includedSummary: z.boolean().default(false),
  tokenBudget: z.number().int().nonnegative(),
  tokensUsed: z.number().int().nonnegative(),
  diagnosticsNote: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type ContextRetrievalLog = z.infer<typeof ContextRetrievalLogSchema>;

export const PromptTemplateSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  tags: z.array(z.string()).default([]),
  content: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type PromptTemplate = z.infer<typeof PromptTemplateSchema>;
