import { describe, expect, it } from "vitest";
import {
  aggregateUsageByDate,
  aggregateUsageByModel,
  computeConnectionUsageMap,
  summarizeUsage,
} from "./index.js";
import type { LocalAllowanceLimit, ProviderConnection, UsageEvent } from "@std-quora/shared";

describe("quota package", () => {
  it("reports observed usage and never fabricates remaining provider quota", () => {
    const summary = summarizeUsage(
      [
        {
          id: "u1",
          timestamp: "2026-12-30T10:00:00.000Z",
          connectionId: "conn-1",
          providerId: "google-gemini",
          modelId: "gemini-3.5-flash-lite",
          promptTokens: 120,
          completionTokens: 80,
          totalTokens: 200,
          tokenSource: "provider-reported",
          requestCount: 1,
          latencyMs: 410,
          status: "success",
        },
      ],
      "2026-12-30T10:01:00.000Z",
    );

    expect(summary.observedRequests).toBe(1);
    expect(summary.observedTotalTokens).toBe(200);
    expect(summary.providerReportedRemaining).toBe("Quota information unavailable");
    expect(summary.estimatedRemainingAllowance).toBeNull();
  });

  it("computes per-connection today/month usage and local allowance estimates separately", () => {
    const connections: ProviderConnection[] = [
      {
        id: "c1",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Personal",
        secureCredentialReference: "vault://1",
        maskedSuffix: "••••1111",
        isDefault: true,
        enabled: true,
        priority: 1,
        status: "healthy",
      },
    ];
    const events: UsageEvent[] = [
      {
        id: "e1",
        timestamp: "2026-12-30T10:00:00.000Z",
        connectionId: "c1",
        providerId: "google-gemini",
        modelId: "gemini-3.5-flash-lite",
        promptTokens: 50,
        completionTokens: 20,
        totalTokens: 70,
        tokenSource: "provider-reported",
        requestCount: 1,
        latencyMs: 300,
        status: "success",
      },
      {
        id: "e2",
        timestamp: "2026-12-28T11:00:00.000Z",
        connectionId: "c1",
        providerId: "google-gemini",
        modelId: "gemini-3.1-flash-lite",
        promptTokens: 100,
        completionTokens: 50,
        totalTokens: 150,
        tokenSource: "estimated",
        requestCount: 1,
        latencyMs: 500,
        status: "error",
      },
    ];
    const limits: LocalAllowanceLimit[] = [
      {
        connectionId: "c1",
        dailyTokenLimit: 1000,
        dailyRequestLimit: 50,
        updatedAt: "2026-12-30T00:00:00.000Z",
      },
    ];

    const map = computeConnectionUsageMap(connections, events, limits, "2026-12-30T12:00:00.000Z");
    expect(map["c1"]?.tokensToday).toBe(70);
    expect(map["c1"]?.tokensThisMonth).toBe(220);
    expect(map["c1"]?.providerReportedQuota).toBe("Quota information unavailable");
    expect(map["c1"]?.usagePercentage).toBe(7);
    expect(map["c1"]?.quotaBasis).toBe("estimated");
    expect(map["c1"]?.locallyEstimatedRemainingTokens).toBe(930);
    expect(map["c1"]?.locallyEstimatedRemainingRequests).toBe(49);

    const byModel = aggregateUsageByModel(events);
    expect(byModel).toHaveLength(2);
    expect(byModel[0]?.totalTokens).toBe(150);

    const byDate = aggregateUsageByDate(events, 7, "2026-12-30T12:00:00.000Z");
    expect(byDate).toHaveLength(7);
    expect(byDate[6]?.totalTokens).toBe(70);

    const byWeek = aggregateUsageByDate(events, 28, "2026-12-30T12:00:00.000Z", "weekly");
    expect(byWeek).toHaveLength(4);
    const byMonth = aggregateUsageByDate(events, 180, "2026-12-30T12:00:00.000Z", "monthly");
    expect(byMonth).toHaveLength(6);
  });
});
