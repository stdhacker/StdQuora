import type { ProviderAdapter, ProviderErrorCategory } from "@std-quora/providers";
import type { AiMode, ModelInfo, NeutralMessage, ProviderConnection } from "@std-quora/shared";

export type QualityPriority = "balanced" | "quality" | "speed";

export interface RoutingCandidate {
  model: ModelInfo;
  connection: ProviderConnection;
  reason: string;
}

export interface RoutePlanResult {
  candidates: RoutingCandidate[];
  blockedReason?: string;
}

export interface RouteSelectionInput {
  mode: AiMode;
  messages: readonly NeutralMessage[];
  models: readonly ModelInfo[];
  connections: readonly ProviderConnection[];
  manualModelId?: string | null;
  allowManualFallback?: boolean;
  qualityPriority?: QualityPriority;
  availableProviderIds?: ReadonlySet<string>;
  smartRoutingEnabled?: boolean;
  automaticFailover?: boolean;
  preferredProviders?: readonly string[];
  providerPriority?: Record<string, number>;
  excludedModelIds?: readonly string[];
  excludedConnectionIds?: readonly string[];
}

export interface RoutedExecutionInput {
  mode: AiMode;
  messages: readonly NeutralMessage[];
  models: readonly ModelInfo[];
  connections: readonly ProviderConnection[];
  adapters: ReadonlyMap<string, ProviderAdapter>;
  getSecret: (referenceId: string) => Promise<string | null>;
  manualModelId?: string | null;
  allowManualFallback?: boolean;
  qualityPriority?: QualityPriority;
  smartRoutingEnabled?: boolean;
  automaticFailover?: boolean;
  preferredProviders?: readonly string[];
  providerPriority?: Record<string, number>;
  excludedModelIds?: readonly string[];
  excludedConnectionIds?: readonly string[];
  requestTimeoutMs?: number;
  signal?: AbortSignal;
  maxOutageRetries?: number;
  baseBackoffMs?: number;
  resolveMessagesForModel?: (model: ModelInfo) => readonly NeutralMessage[];
  onConnectionHealthChange?: (
    connectionId: string,
    status: ProviderConnection["status"],
    errorMessage: string,
  ) => void;
  onAttemptStart?: (
    candidate: RoutingCandidate,
    isFallback: boolean,
    fallbackReason: string | null,
  ) => void;
}

export type RoutedStreamEvent =
  | {
      type: "route-selected";
      candidate: RoutingCandidate;
      fallbackOccurred: boolean;
      fallbackReason: string | null;
    }
  | {
      type: "text-delta";
      textDelta: string;
    }
  | {
      type: "done";
      candidate: RoutingCandidate;
      fallbackOccurred: boolean;
      fallbackReason: string | null;
      retryCount: number;
      promptTokens?: number;
      completionTokens?: number;
      totalTokens?: number;
    }
  | {
      type: "error";
      errorCategory: ProviderErrorCategory;
      errorMessage: string;
      candidate?: RoutingCandidate;
      fallbackOccurred: boolean;
      fallbackReason: string | null;
      retryCount: number;
    };

const LOCKED_MSG =
  "STD QUORA routing module is locked. Run `node scripts/repo-vault.mjs unlock` with STDQ_REPO_KEY.";

export function applyLowTokenSaverHistory(messages: readonly NeutralMessage[]): NeutralMessage[] {
  return [...messages];
}

export function buildRoutePlan(_input: RouteSelectionInput): RoutePlanResult {
  return { candidates: [], blockedReason: LOCKED_MSG };
}

export async function* executeRoutedStream(
  _input: RoutedExecutionInput,
): AsyncIterable<RoutedStreamEvent> {
  yield {
    type: "error",
    errorCategory: "auth-failed",
    errorMessage: LOCKED_MSG,
    fallbackOccurred: false,
    fallbackReason: null,
    retryCount: 0,
  };
}
