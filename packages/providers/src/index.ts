import type {
  ModelCapability,
  ModelInfo,
  NeutralMessage,
  ProviderConnection,
} from "@std-quora/shared";
import type { ProviderErrorCategory } from "./errors.ts";

export interface ValidationResult {
  valid: boolean;
  errorCategory?: ProviderErrorCategory;
  message?: string;
}

export interface NormalizedRequest {
  modelId: string;
  messages: NeutralMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  customBaseUrl?: string;
  signal?: AbortSignal;
}

export interface NormalizedChunk {
  type: "text-delta" | "done" | "error";
  textDelta?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  errorCategory?: ProviderErrorCategory;
  errorMessage?: string;
}

export interface ProviderUsageSnapshot {
  source: "provider-api" | "response-headers" | "unavailable";
  remainingRequests?: number | null;
  remainingTokens?: number | null;
  resetAt?: string | null;
  lastUpdated: string;
}

/**
 * Normalized provider adapter contract.
 * Every adapter converts provider-neutral `NeutralMessage[]` into its native API payload.
 */
export interface ProviderAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly documentationUrl: string;
  readonly supportedCapabilities: readonly ModelCapability[];
  listModels(secret?: string): Promise<ModelInfo[]>;
  validateConnection(connection: ProviderConnection, secret: string): Promise<ValidationResult>;
  generate(request: NormalizedRequest, secret: string): AsyncIterable<NormalizedChunk>;
  getUsage?(connection: ProviderConnection, secret: string): Promise<ProviderUsageSnapshot | null>;
}

export * from "./errors.ts";
export * from "./catalogue.ts";
export * from "./policies.ts";
export * from "./providers.registry.ts";
export { GeminiAdapter, toGeminiRequestBody } from "./gemini/GeminiAdapter.ts";
export {
  OpenAiCompatibleAdapter,
  toOpenAiMessages,
} from "./openai-compatible/OpenAiCompatibleAdapter.ts";
export { AnthropicAdapter } from "./anthropic/AnthropicAdapter.ts";

import { AnthropicAdapter } from "./anthropic/AnthropicAdapter.ts";
import { GeminiAdapter } from "./gemini/GeminiAdapter.ts";
import { OpenAiCompatibleAdapter } from "./openai-compatible/OpenAiCompatibleAdapter.ts";
import { getProviderMetadata, PROVIDER_REGISTRY } from "./providers.registry.ts";

export function createProviderAdapter(
  providerId: string,
  fetchImpl?: typeof fetch,
): ProviderAdapter | null {
  const meta = getProviderMetadata(providerId);
  if (!meta) return null;
  if (meta.kind === "gemini") return new GeminiAdapter(fetchImpl);
  if (meta.kind === "anthropic") return new AnthropicAdapter(fetchImpl);
  return new OpenAiCompatibleAdapter(meta.id, fetchImpl);
}

export function createDefaultAdapters(fetchImpl?: typeof fetch): Map<string, ProviderAdapter> {
  const map = new Map<string, ProviderAdapter>();
  for (const meta of PROVIDER_REGISTRY) {
    const adapter = createProviderAdapter(meta.id, fetchImpl);
    if (adapter) {
      map.set(meta.id, adapter);
    }
  }
  return map;
}
