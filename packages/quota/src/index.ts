import type { LocalAllowanceLimit, ProviderConnection, UsageEvent } from "@std-quora/shared";

export interface QuotaSummary {
  observedRequests: number;
  observedPromptTokens: number;
  observedCompletionTokens: number;
  observedTotalTokens: number;
  providerReportedRemaining: string;
  estimatedRemainingAllowance: string | null;
  lastUpdated: string;
}

export interface ConnectionRecentError {
  timestamp: string;
  message: string;
  modelId: string;
}

export interface ConnectionUsageObservation {
  connectionId: string;
  observedRequests: number;
  successfulRequests: number;
  failedRequests: number;
  observedPromptTokens: number;
  observedCompletionTokens: number;
  observedTotalTokens: number;
  tokensToday: number;
  requestsToday: number;
  tokensThisMonth: number;
  errorCount: number;
  averageLatencyMs: number | null;
  lastRequestAt: string | null;
  lastSuccessAt: string | null;
  lastFailedAt: string | null;
  lastRefreshedAt: string | null;
  lastError: string | null;
  recentErrors: ConnectionRecentError[];
  quotaBasis: "provider-reported" | "estimated" | "unavailable";
  providerReportedQuota: string;
  usedQuotaValue: number | null;
  remainingQuotaValue: number | null;
  totalQuotaValue: number | null;
  usagePercentage: number | null;
  locallyEstimatedRemainingTokens: number | null;
  locallyEstimatedRemainingRequests: number | null;
  resetTime: string | null;
}

export interface ModelUsageBucket {
  providerId: string;
  modelId: string;
  requests: number;
  failedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface DailyUsageBucket {
  date: string;
  label: string;
  requests: number;
  failedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export function summarizeUsage(
  events: readonly UsageEvent[],
  nowIso = new Date().toISOString(),
): QuotaSummary {
  let observedPromptTokens = 0;
  let observedCompletionTokens = 0;
  let observedTotalTokens = 0;
  let observedRequests = 0;

  for (const event of events) {
    observedRequests += event.requestCount;
    observedPromptTokens += event.promptTokens ?? 0;
    observedCompletionTokens += event.completionTokens ?? 0;
    observedTotalTokens += event.totalTokens ?? 0;
  }

  return {
    observedRequests,
    observedPromptTokens,
    observedCompletionTokens,
    observedTotalTokens,
    providerReportedRemaining: "Quota information unavailable",
    estimatedRemainingAllowance: null,
    lastUpdated: nowIso,
  };
}

/**
 * Aggregates per-connection usage accurately across up to hundreds of independent connections.
 * Never invents provider-reported remaining quota, reset times, or total quota.
 */
export function computeConnectionUsageMap(
  connections: readonly ProviderConnection[],
  events: readonly UsageEvent[],
  localLimits: readonly LocalAllowanceLimit[] = [],
  nowIso = new Date().toISOString(),
): Record<string, ConnectionUsageObservation> {
  const todayPrefix = nowIso.slice(0, 10);
  const monthPrefix = nowIso.slice(0, 7);
  const limitsByConn = new Map(localLimits.map((l) => [l.connectionId, l]));

  const result: Record<string, ConnectionUsageObservation> = {};
  const latencyAccum: Record<string, { sum: number; count: number }> = {};

  for (const conn of connections) {
    const reported = conn.providerReportedQuota;
    const hasProviderQuota =
      reported &&
      reported.source !== "unavailable" &&
      (typeof reported.remaining === "number" || typeof reported.total === "number");

    let providerQuotaText = "Quota information unavailable";
    let usedQuotaValue: number | null = reported?.used ?? null;
    const remainingQuotaValue: number | null = reported?.remaining ?? null;
    const totalQuotaValue: number | null = reported?.total ?? null;
    let usagePercentage: number | null = null;
    let quotaBasis: ConnectionUsageObservation["quotaBasis"] = "unavailable";

    if (hasProviderQuota && reported) {
      quotaBasis = "provider-reported";
      const unitLabel = reported.unit ?? "";
      if (typeof reported.remaining === "number" && typeof reported.total === "number") {
        usedQuotaValue = reported.used ?? Math.max(0, reported.total - reported.remaining);
        usagePercentage =
          reported.total > 0
            ? Math.min(100, Math.max(0, Math.round((usedQuotaValue / reported.total) * 100)))
            : null;
        providerQuotaText =
          `${reported.remaining.toLocaleString()} / ${reported.total.toLocaleString()} ${unitLabel} left`.trim();
      } else if (typeof reported.remaining === "number") {
        providerQuotaText = `${reported.remaining.toLocaleString()} ${unitLabel} remaining`.trim();
      } else if (reported.note) {
        providerQuotaText = reported.note;
      }
    } else if (reported?.note) {
      providerQuotaText = reported.note;
    }

    result[conn.id] = {
      connectionId: conn.id,
      observedRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      observedPromptTokens: 0,
      observedCompletionTokens: 0,
      observedTotalTokens: 0,
      tokensToday: 0,
      requestsToday: 0,
      tokensThisMonth: 0,
      errorCount: 0,
      averageLatencyMs: null,
      lastRequestAt: conn.lastSuccessfulRequestAt ?? conn.lastFailedRequestAt ?? null,
      lastSuccessAt: conn.lastSuccessfulRequestAt ?? null,
      lastFailedAt: conn.lastFailedRequestAt ?? null,
      lastRefreshedAt:
        conn.lastQuotaRefreshAt ?? conn.lastHealthCheckAt ?? conn.lastValidatedAt ?? null,
      lastError: conn.lastErrorCategory ?? null,
      recentErrors: [],
      quotaBasis,
      providerReportedQuota: providerQuotaText,
      usedQuotaValue,
      remainingQuotaValue,
      totalQuotaValue,
      usagePercentage,
      locallyEstimatedRemainingTokens: null,
      locallyEstimatedRemainingRequests: null,
      resetTime: reported?.resetAt ?? null,
    };
    latencyAccum[conn.id] = { sum: 0, count: 0 };
  }

  for (const evt of events) {
    const entry = result[evt.connectionId];
    if (!entry) continue;

    const pTok = evt.promptTokens ?? 0;
    const cTok = evt.completionTokens ?? 0;
    const total = evt.totalTokens ?? pTok + cTok;

    entry.observedRequests += evt.requestCount;
    if (evt.status === "success") {
      entry.successfulRequests += evt.requestCount;
      if (!entry.lastSuccessAt || Date.parse(evt.timestamp) > Date.parse(entry.lastSuccessAt)) {
        entry.lastSuccessAt = evt.timestamp;
      }
    } else if (evt.status === "error") {
      entry.failedRequests += evt.requestCount;
      entry.errorCount += 1;
      if (!entry.lastFailedAt || Date.parse(evt.timestamp) > Date.parse(entry.lastFailedAt)) {
        entry.lastFailedAt = evt.timestamp;
      }
      if (entry.recentErrors.length < 10) {
        entry.recentErrors.push({
          timestamp: evt.timestamp,
          message: evt.errorMessage ?? entry.lastError ?? "Request error",
          modelId: evt.modelId,
        });
      }
    }

    entry.observedPromptTokens += pTok;
    entry.observedCompletionTokens += cTok;
    entry.observedTotalTokens += total;

    if (evt.timestamp.startsWith(todayPrefix)) {
      entry.tokensToday += total;
      entry.requestsToday += evt.requestCount;
    }
    if (evt.timestamp.startsWith(monthPrefix)) {
      entry.tokensThisMonth += total;
    }

    const lat = latencyAccum[evt.connectionId]!;
    lat.sum += evt.latencyMs;
    lat.count += 1;
    entry.averageLatencyMs = Math.round(lat.sum / lat.count);

    if (!entry.lastRequestAt || Date.parse(evt.timestamp) > Date.parse(entry.lastRequestAt)) {
      entry.lastRequestAt = evt.timestamp;
    }
  }

  for (const conn of connections) {
    const entry = result[conn.id]!;
    const limit = limitsByConn.get(conn.id);
    if (limit?.dailyTokenLimit) {
      entry.locallyEstimatedRemainingTokens = Math.max(
        0,
        limit.dailyTokenLimit - entry.tokensToday,
      );
      if (entry.quotaBasis === "unavailable") {
        entry.quotaBasis = "estimated";
        entry.usedQuotaValue = entry.tokensToday;
        entry.totalQuotaValue = limit.dailyTokenLimit;
        entry.remainingQuotaValue = entry.locallyEstimatedRemainingTokens;
        entry.usagePercentage = Math.min(
          100,
          Math.max(0, Math.round((entry.tokensToday / limit.dailyTokenLimit) * 100)),
        );
      }
    }
    if (limit?.dailyRequestLimit) {
      entry.locallyEstimatedRemainingRequests = Math.max(
        0,
        limit.dailyRequestLimit - entry.requestsToday,
      );
      if (entry.quotaBasis === "unavailable" && entry.usagePercentage === null) {
        entry.quotaBasis = "estimated";
        entry.usedQuotaValue = entry.requestsToday;
        entry.totalQuotaValue = limit.dailyRequestLimit;
        entry.remainingQuotaValue = entry.locallyEstimatedRemainingRequests;
        entry.usagePercentage = Math.min(
          100,
          Math.max(0, Math.round((entry.requestsToday / limit.dailyRequestLimit) * 100)),
        );
      }
    }
  }

  return result;
}

export function aggregateUsageByModel(events: readonly UsageEvent[]): ModelUsageBucket[] {
  const map = new Map<string, ModelUsageBucket>();
  for (const evt of events) {
    const key = `${evt.providerId}::${evt.modelId}`;
    const existing = map.get(key) ?? {
      providerId: evt.providerId,
      modelId: evt.modelId,
      requests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
    existing.requests += evt.requestCount;
    if (evt.status === "error") existing.failedRequests += evt.requestCount;
    existing.promptTokens += evt.promptTokens ?? 0;
    existing.completionTokens += evt.completionTokens ?? 0;
    existing.totalTokens += evt.totalTokens ?? 0;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.totalTokens - a.totalTokens);
}

export function aggregateUsageByDate(
  events: readonly UsageEvent[],
  days = 7,
  nowIso = new Date().toISOString(),
  granularity: "daily" | "weekly" | "monthly" = "daily",
): DailyUsageBucket[] {
  const endMs = Date.parse(`${nowIso.slice(0, 10)}T00:00:00.000Z`);

  if (granularity === "monthly") {
    const monthBuckets = new Map<string, DailyUsageBucket>();
    const out: DailyUsageBucket[] = [];
    const baseDate = new Date(endMs);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - i, 1));
      const key = d.toISOString().slice(0, 7);
      const bucket: DailyUsageBucket = {
        date: key,
        label: key,
        requests: 0,
        failedRequests: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      };
      out.push(bucket);
      monthBuckets.set(key, bucket);
    }
    for (const evt of events) {
      const b = monthBuckets.get(evt.timestamp.slice(0, 7));
      if (!b) continue;
      b.requests += evt.requestCount;
      if (evt.status === "error") b.failedRequests += evt.requestCount;
      b.promptTokens += evt.promptTokens ?? 0;
      b.completionTokens += evt.completionTokens ?? 0;
      b.totalTokens += evt.totalTokens ?? 0;
    }
    return out;
  }

  if (granularity === "weekly") {
    const weeksCount = Math.max(4, Math.ceil(days / 7));
    const out: DailyUsageBucket[] = [];
    for (let w = weeksCount - 1; w >= 0; w--) {
      const weekEnd = endMs - w * 7 * 86_400_000;
      const weekStart = weekEnd - 6 * 86_400_000;
      const label = new Date(weekStart).toISOString().slice(5, 10);
      out.push({
        date: new Date(weekStart).toISOString().slice(0, 10),
        label: `Wk ${label}`,
        requests: 0,
        failedRequests: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      });
    }
    for (const evt of events) {
      const evtMs = Date.parse(`${evt.timestamp.slice(0, 10)}T00:00:00.000Z`);
      const daysAgo = Math.floor((endMs - evtMs) / 86_400_000);
      if (daysAgo < 0) continue;
      const weekIdxFromEnd = Math.floor(daysAgo / 7);
      const idx = out.length - 1 - weekIdxFromEnd;
      const b = out[idx];
      if (!b) continue;
      b.requests += evt.requestCount;
      if (evt.status === "error") b.failedRequests += evt.requestCount;
      b.promptTokens += evt.promptTokens ?? 0;
      b.completionTokens += evt.completionTokens ?? 0;
      b.totalTokens += evt.totalTokens ?? 0;
    }
    return out;
  }

  const buckets: DailyUsageBucket[] = [];
  const byDate = new Map<string, DailyUsageBucket>();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(endMs - i * 86_400_000).toISOString().slice(0, 10);
    const bucket: DailyUsageBucket = {
      date: d,
      label: d.slice(5),
      requests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
    buckets.push(bucket);
    byDate.set(d, bucket);
  }

  for (const evt of events) {
    const dateKey = evt.timestamp.slice(0, 10);
    const bucket = byDate.get(dateKey);
    if (bucket) {
      bucket.requests += evt.requestCount;
      if (evt.status === "error") bucket.failedRequests += evt.requestCount;
      bucket.promptTokens += evt.promptTokens ?? 0;
      bucket.completionTokens += evt.completionTokens ?? 0;
      bucket.totalTokens += evt.totalTokens ?? 0;
    }
  }

  return buckets;
}
