import type { AiMode, ModelInfo, NeutralMessage, ProviderConnection } from "@std-quora/shared";

export interface ModelSwitchWarning {
  compatible: boolean;
  warnings: string[];
}

/**
 * Checks whether switching to `targetModel` mid-conversation or regenerating a message
 * would lose attachments or exceed context limits. Never silently drops content.
 */
export function validateModelCompatibility(
  messages: readonly NeutralMessage[],
  targetModel: ModelInfo,
  estimatedTokens: number,
): ModelSwitchWarning {
  const warnings: string[] = [];

  const hasImages = messages.some((msg) => msg.parts.some((part) => part.type === "image"));
  const hasDocuments = messages.some((msg) => msg.parts.some((part) => part.type === "document"));

  if (hasImages && !targetModel.vision) {
    warnings.push(
      `Model "${targetModel.displayName}" does not support image understanding; existing images cannot be sent silently.`,
    );
  }

  if (
    hasDocuments &&
    !targetModel.capabilities.includes("document") &&
    !targetModel.capabilities.includes("text")
  ) {
    warnings.push(
      `Model "${targetModel.displayName}" does not support document analysis for attached files.`,
    );
  }

  if (targetModel.contextWindow !== null && estimatedTokens > targetModel.contextWindow) {
    warnings.push(
      `Conversation history (~${estimatedTokens} tokens) exceeds "${targetModel.displayName}" context window (${targetModel.contextWindow} tokens).`,
    );
  }

  return {
    compatible: warnings.length === 0,
    warnings,
  };
}

/**
 * Reorders connection priority within the same provider and normalizes priorities to 1..N.
 */
export function reorderConnectionPriority(
  connections: readonly ProviderConnection[],
  connectionId: string,
  direction: "up" | "down",
): ProviderConnection[] {
  const target = connections.find((c) => c.id === connectionId);
  if (!target) return [...connections];

  const group = connections
    .filter((c) => c.providerId === target.providerId)
    .sort((a, b) => a.priority - b.priority);

  const idx = group.findIndex((c) => c.id === connectionId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= group.length) {
    return [...connections];
  }

  const reordered = [...group];
  const temp = reordered[idx]!;
  reordered[idx] = reordered[swapIdx]!;
  reordered[swapIdx] = temp;

  const updatedPriorityById = new Map<string, number>();
  reordered.forEach((conn, index) => {
    updatedPriorityById.set(conn.id, index + 1);
  });

  return connections.map((c) =>
    updatedPriorityById.has(c.id) ? { ...c, priority: updatedPriorityById.get(c.id)! } : c,
  );
}

/**
 * Returns eligible connections for a provider ordered with the default key first,
 * followed by connection health and ascending priority. Excludes disabled and
 * invalid-key / quota-exhausted connections.
 */
export function selectEligibleConnections(
  connections: readonly ProviderConnection[],
  providerId: string,
  excludedConnectionIds?: ReadonlySet<string>,
): ProviderConnection[] {
  const healthRank = (status: ProviderConnection["status"]): number => {
    if (status === "healthy") return 0;
    if (status === "unknown") return 1;
    if (status === "temporarily-unavailable" || status === "network-error") return 2;
    if (status === "rate-limited") return 3;
    return 4;
  };

  const quotaRemainingScore = (conn: ProviderConnection): number => {
    const rem = conn.providerReportedQuota?.remaining;
    return typeof rem === "number" ? rem : -1;
  };

  return connections
    .filter(
      (c) =>
        c.providerId === providerId &&
        c.enabled &&
        (!excludedConnectionIds || !excludedConnectionIds.has(c.id)) &&
        c.status !== "disabled" &&
        c.status !== "invalid-key" &&
        c.status !== "auth-failed" &&
        c.status !== "quota-exhausted",
    )
    .sort((a, b) => {
      if (a.isDefault !== b.isDefault) {
        return a.isDefault ? -1 : 1;
      }
      const rankDiff = healthRank(a.status) - healthRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      const quotaDiff = quotaRemainingScore(b) - quotaRemainingScore(a);
      if (quotaDiff !== 0) return quotaDiff;
      return a.priority - b.priority;
    });
}

export interface RouteDecision {
  mode: AiMode;
  providerId: string;
  modelId: string;
  reason: string;
}

export * from "./classifier.ts";
export * from "./documents.ts";
export * from "./key-portability.ts";
export * from "./memory.ts";
export * from "./router.ts";
