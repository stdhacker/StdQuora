import {
  PROVIDER_REGISTRY,
  VERIFIED_MODEL_CATALOGUE,
  type ProviderMetadata,
} from "@std-quora/providers";
import type {
  Conversation,
  ModelInfo,
  NeutralMessage,
  ProviderConnection,
  UsageEvent,
} from "@std-quora/shared";

export type NavSection = "chat" | "connections" | "usage" | "settings";

export interface ProviderMeta extends ProviderMetadata {
  corsNote: string;
  quotaNote: string;
  liveAdapterReady: boolean;
}

export interface MockDocumentItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  extractedText: string;
  extractionStatus: "local-ready" | "chunked";
  chunks: number;
}

export const MOCK_PROVIDERS: ProviderMeta[] = PROVIDER_REGISTRY.map((p) => ({
  ...p,
  corsNote: p.requiresKey
    ? `Encrypted in device vault. Quota scope: ${p.quotaScope}.`
    : `Local / self-hosted endpoint (${p.defaultBaseUrl}).`,
  quotaNote: p.accountLimitSummary,
  liveAdapterReady: true,
}));

export const MOCK_MODELS: ModelInfo[] = VERIFIED_MODEL_CATALOGUE;

export const MOCK_CONNECTIONS: ProviderConnection[] = [];
export const MOCK_CONVERSATIONS: Conversation[] = [];
export const MOCK_MESSAGES: NeutralMessage[] = [];
export const MOCK_USAGE_EVENTS: UsageEvent[] = [];
export const MOCK_DOCUMENTS: MockDocumentItem[] = [];
