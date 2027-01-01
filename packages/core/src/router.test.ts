import { describe, expect, it, vi } from "vitest";
import type { NormalizedChunk, ProviderAdapter } from "@std-quora/providers";
import type { ModelInfo, NeutralMessage, ProviderConnection } from "@std-quora/shared";
import { classifyTask } from "./classifier.ts";
import { isConnectionInCooldown, selectEligibleConnections } from "./index.ts";
import { buildRoutePlan, executeRoutedStream } from "./router.ts";

const makeMsg = (text: string, extraParts: NeutralMessage["parts"] = []): NeutralMessage => ({
  id: "m1",
  conversationId: "c1",
  role: "user",
  createdAt: "2026-12-30T00:00:00.000Z",
  parts: [{ type: "text", text }, ...extraParts],
});

const models: ModelInfo[] = [
  {
    id: "gemini-3.5-flash-lite",
    providerId: "google-gemini",
    providerModelId: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash-Lite",
    capabilities: ["text", "coding", "vision", "document"],
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    streaming: true,
    vision: true,
    imageGeneration: false,
    toolCalling: true,
    structuredOutput: true,
    documentationUrl: "https://ai.google.dev",
    status: "active",
    verifiedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "gemini-3.1-pro-preview",
    providerId: "google-gemini",
    providerModelId: "gemini-3.1-pro-preview",
    displayName: "Gemini 3.1 Pro (Preview)",
    capabilities: ["text", "reasoning", "coding", "vision", "document"],
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    streaming: true,
    vision: true,
    imageGeneration: false,
    toolCalling: true,
    structuredOutput: true,
    documentationUrl: "https://ai.google.dev",
    status: "active",
    verifiedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "gemini-3-pro-image-preview",
    providerId: "google-gemini",
    providerModelId: "gemini-3-pro-image-preview",
    displayName: "Gemini 3 Pro Image",
    capabilities: ["image-generation", "vision", "text"],
    contextWindow: 32768,
    maxOutputTokens: 8192,
    streaming: false,
    vision: true,
    imageGeneration: true,
    toolCalling: false,
    structuredOutput: false,
    documentationUrl: "https://ai.google.dev",
    status: "active",
    verifiedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "groq-llama-fast",
    providerId: "groq",
    providerModelId: "llama-3.1-8b-instant",
    displayName: "Llama 3.1 8B Instant",
    capabilities: ["text", "coding"],
    contextWindow: 131072,
    maxOutputTokens: 8192,
    streaming: true,
    vision: false,
    imageGeneration: false,
    toolCalling: true,
    structuredOutput: true,
    documentationUrl: "https://console.groq.com/docs",
    status: "active",
    verifiedAt: "2026-12-30T00:00:00.000Z",
  },
];

const connections: ProviderConnection[] = [
  {
    id: "conn-1",
    providerId: "google-gemini",
    ownerScope: "local-user",
    label: "Gemini Primary",
    secureCredentialReference: "ref-1",
    maskedSuffix: "••••1111",
    isDefault: true,
    enabled: true,
    priority: 1,
    status: "healthy",
  },
  {
    id: "conn-2",
    providerId: "google-gemini",
    ownerScope: "local-user",
    label: "Gemini Backup Same Provider",
    secureCredentialReference: "ref-2",
    maskedSuffix: "••••2222",
    isDefault: false,
    enabled: true,
    priority: 2,
    status: "healthy",
  },
  {
    id: "conn-groq",
    providerId: "groq",
    ownerScope: "local-user",
    label: "Groq Default",
    secureCredentialReference: "ref-groq",
    maskedSuffix: "••••3333",
    isDefault: true,
    enabled: true,
    priority: 1,
    status: "healthy",
  },
];

function makeAdapter(
  handler: (secret: string, modelId: string) => AsyncIterable<NormalizedChunk>,
): ProviderAdapter {
  return {
    id: "google-gemini",
    displayName: "Google Gemini",
    documentationUrl: "https://ai.google.dev",
    supportedCapabilities: ["text", "reasoning", "coding", "vision", "document"],
    listModels: async () => models,
    validateConnection: async () => ({ valid: true }),
    generate: (req, secret) => handler(secret, req.modelId),
  };
}

describe("task classifier & route planner", () => {
  it("classifies coding, reasoning, vision, document, and simple Q&A", () => {
    expect(classifyTask([makeMsg("Fix this TypeScript bug in function foo()")]).category).toBe(
      "coding",
    );
    expect(classifyTask([makeMsg("Prove this algorithm step-by-step")]).category).toBe("reasoning");
    expect(
      classifyTask([
        makeMsg("What is in this screenshot?", [
          {
            type: "image",
            attachmentId: "a1",
            mimeType: "image/png",
            dataRef: "data:image/png;base64,AA",
          },
        ]),
      ]).category,
    ).toBe("image-understanding");
    expect(
      classifyTask([
        makeMsg("Summarize", [
          { type: "document", attachmentId: "d1", title: "doc.pdf", extractedText: "hello" },
        ]),
      ]).category,
    ).toBe("document-analysis");
    expect(classifyTask([makeMsg("Hello there!")]).category).toBe("simple-qa");
    expect(classifyTask([makeMsg("Generate an image of a calm dark workspace")]).category).toBe(
      "image-generation",
    );
  });

  it("never substitutes another model in Manual mode unless allowManualFallback is enabled", () => {
    const strictPlan = buildRoutePlan({
      mode: "manual",
      messages: [makeMsg("Hi")],
      models,
      connections,
      manualModelId: "gemini-3.1-pro-preview",
      allowManualFallback: false,
    });
    expect(strictPlan.candidates.every((c) => c.model.id === "gemini-3.1-pro-preview")).toBe(true);

    const fallbackPlan = buildRoutePlan({
      mode: "manual",
      messages: [makeMsg("Hi")],
      models,
      connections,
      manualModelId: "gemini-3.1-pro-preview",
      allowManualFallback: true,
    });
    expect(fallbackPlan.candidates.some((c) => c.model.id === "gemini-3.5-flash-lite")).toBe(true);
  });

  it("picks lightweight models and limits output/history in Low (Token Saver) mode", () => {
    const longHistory: NeutralMessage[] = Array.from({ length: 12 }, (_, idx) => ({
      id: `m-${idx}`,
      conversationId: "c1",
      role: idx % 2 === 0 ? "user" : "assistant",
      createdAt: "2026-12-30T00:00:00.000Z",
      parts: [{ type: "text", text: `Turn ${idx}` }],
    }));

    const lowPlan = buildRoutePlan({
      mode: "low",
      messages: longHistory,
      models,
      connections,
      qualityPriority: "quality",
    });
    const firstId = lowPlan.candidates[0]?.model.id;
    expect(firstId === "gemini-3.5-flash-lite" || firstId === "groq-llama-fast").toBe(true);
    expect(lowPlan.candidates[0]?.reason).toContain("Low (Token Saver)");
  });
});

describe("executeRoutedStream failover & no-key-rotation rules", () => {
  it("never rotates keys within the same provider to bypass rate limits, while allowing cross-provider fallback", async () => {
    let callsToBackupSameProvider = 0;
    const geminiAdapter = makeAdapter(async function* (secret) {
      if (secret === "secret-2") callsToBackupSameProvider += 1;
      yield { type: "error", errorCategory: "rate-limit", errorMessage: "429 limit hit" };
    });
    const groqAdapter: ProviderAdapter = {
      id: "groq",
      displayName: "Groq",
      documentationUrl: "https://console.groq.com",
      supportedCapabilities: ["text", "coding"],
      listModels: async () => models.filter((m) => m.providerId === "groq"),
      validateConnection: async () => ({ valid: true }),
      generate: async function* () {
        yield { type: "text-delta", textDelta: "Cross-provider fallback reply" };
        yield { type: "done", promptTokens: 5, completionTokens: 4, totalTokens: 9 };
      },
    };

    const healthUpdates: Array<{ id: string; status: string }> = [];
    const events = [];
    for await (const evt of executeRoutedStream({
      mode: "manual",
      manualModelId: "gemini-3.5-flash-lite",
      allowManualFallback: true,
      messages: [makeMsg("Hello")],
      models,
      connections,
      adapters: new Map([
        ["google-gemini", geminiAdapter],
        ["groq", groqAdapter],
      ]),
      getSecret: async (ref) =>
        ref === "ref-1" ? "secret-1" : ref === "ref-2" ? "secret-2" : "secret-groq",
      baseBackoffMs: 0,
      onConnectionHealthChange: (id, status) => healthUpdates.push({ id, status }),
    })) {
      events.push(evt);
    }

    expect(callsToBackupSameProvider).toBe(0);
    expect(healthUpdates).toEqual([
      { id: "conn-1", status: "rate-limited" },
      { id: "conn-groq", status: "healthy" },
    ]);
    const done = events.find((e) => e.type === "done");
    expect(done?.type).toBe("done");
    if (done?.type === "done") {
      expect(done.fallbackOccurred).toBe(true);
      expect(done.candidate.connection.providerId).toBe("groq");
      expect(done.fallbackReason).toContain("Groq Default");
    }
  });

  it("marks invalid-key with zero retries and stops rather than rotating same-provider keys", async () => {
    let secret1Attempts = 0;
    let secret2Attempts = 0;
    const adapter = makeAdapter(async function* (secret) {
      if (secret === "secret-1") {
        secret1Attempts += 1;
        yield { type: "error", errorCategory: "invalid-key", errorMessage: "401 bad key" };
        return;
      }
      secret2Attempts += 1;
      yield { type: "text-delta", textDelta: "OK" };
      yield { type: "done" };
    });

    const healthSpy = vi.fn();
    const events = [];
    for await (const evt of executeRoutedStream({
      mode: "manual",
      manualModelId: "gemini-3.5-flash-lite",
      messages: [makeMsg("Hi")],
      models,
      connections,
      adapters: new Map([["google-gemini", adapter]]),
      getSecret: async (ref) => (ref === "ref-1" ? "secret-1" : "secret-2"),
      baseBackoffMs: 0,
      onConnectionHealthChange: healthSpy,
    })) {
      events.push(evt);
    }

    expect(secret1Attempts).toBe(1);
    expect(secret2Attempts).toBe(0);
    expect(healthSpy).toHaveBeenCalledWith("conn-1", "invalid-key", "401 bad key");
    expect(events.some((e) => e.type === "error")).toBe(true);
  });

  it("retries 5xx outages up to maxOutageRetries before cross-provider fallback", async () => {
    let secret1Attempts = 0;
    const geminiAdapter = makeAdapter(async function* () {
      secret1Attempts += 1;
      yield { type: "error", errorCategory: "provider-outage", errorMessage: "503 unavailable" };
    });
    const groqAdapter: ProviderAdapter = {
      id: "groq",
      displayName: "Groq",
      documentationUrl: "https://console.groq.com",
      supportedCapabilities: ["text", "coding"],
      listModels: async () => models.filter((m) => m.providerId === "groq"),
      validateConnection: async () => ({ valid: true }),
      generate: async function* () {
        yield { type: "text-delta", textDelta: "Failover succeeded" };
        yield { type: "done" };
      },
    };

    const events = [];
    for await (const evt of executeRoutedStream({
      mode: "manual",
      manualModelId: "gemini-3.5-flash-lite",
      allowManualFallback: true,
      messages: [makeMsg("Hi")],
      models,
      connections,
      adapters: new Map([
        ["google-gemini", geminiAdapter],
        ["groq", groqAdapter],
      ]),
      getSecret: async (ref) => (ref === "ref-1" ? "secret-1" : "secret-groq"),
      maxOutageRetries: 2,
      baseBackoffMs: 0,
    })) {
      events.push(evt);
    }

    expect(secret1Attempts).toBe(3); // 1 initial + 2 retries
    const done = events.find((e) => e.type === "done");
    expect(done?.type).toBe("done");
    if (done?.type === "done") {
      expect(done.retryCount).toBe(2);
      expect(done.fallbackOccurred).toBe(true);
      expect(done.candidate.connection.providerId).toBe("groq");
    }
  });

  it("never routes around content-policy refusals", async () => {
    let totalCalls = 0;
    const adapter = makeAdapter(async function* () {
      totalCalls += 1;
      yield { type: "error", errorCategory: "content-refusal", errorMessage: "Blocked by safety" };
    });

    const events = [];
    for await (const evt of executeRoutedStream({
      mode: "smart",
      messages: [makeMsg("unsafe prompt")],
      models,
      connections,
      adapters: new Map([["google-gemini", adapter]]),
      getSecret: async () => "secret-1",
      baseBackoffMs: 0,
    })) {
      events.push(evt);
    }

    expect(totalCalls).toBe(1);
    const err = events.find((e) => e.type === "error");
    expect(err?.type).toBe("error");
    if (err?.type === "error") {
      expect(err.errorCategory).toBe("content-refusal");
      expect(err.fallbackOccurred).toBe(false);
    }
  });

  it("stops immediately when cancelled via AbortSignal", async () => {
    const controller = new AbortController();
    controller.abort();

    const adapter = makeAdapter(async function* () {
      yield { type: "text-delta", textDelta: "Should not run" };
      yield { type: "done" };
    });

    const events = [];
    for await (const evt of executeRoutedStream({
      mode: "auto",
      messages: [makeMsg("Hi")],
      models,
      connections,
      adapters: new Map([["google-gemini", adapter]]),
      getSecret: async () => "secret-1",
      signal: controller.signal,
    })) {
      events.push(evt);
    }

    const err = events.find((e) => e.type === "error");
    expect(err?.type).toBe("error");
    if (err?.type === "error") {
      expect(err.errorCategory).toBe("cancelled");
    }
  });

  it("respects excludedConnectionIds, excludedModelIds, and preferredProviders settings", () => {
    const multiAcctConns: ProviderConnection[] = [
      ...connections,
      {
        id: "conn-3",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Google Account 02",
        accountIdentity: "Google Account 02",
        projectLabel: "Project 02",
        secureCredentialReference: "ref-3",
        maskedSuffix: "••••3333",
        isDefault: false,
        enabled: true,
        priority: 2,
        status: "healthy",
      },
    ];

    const plan = buildRoutePlan({
      mode: "smart",
      messages: [makeMsg("Explain quantum tunneling carefully")],
      models,
      connections: multiAcctConns,
      excludedConnectionIds: ["conn-1"],
      excludedModelIds: ["gemini-3.1-pro-preview"],
      preferredProviders: ["groq"],
    });

    expect(plan.candidates[0]?.connection.id).not.toBe("conn-1");
    expect(plan.candidates[0]?.connection.providerId).toBe("groq");
    expect(plan.candidates.every((c) => c.model.id !== "gemini-3.1-pro-preview")).toBe(true);
  });

  it("evaluates an independent Google identity as failover while skipping exhausted ones", async () => {
    const multiConns: ProviderConnection[] = [
      {
        id: "g-acct-1",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Google Account 01",
        accountIdentity: "Google Account 01",
        projectLabel: "Project 01",
        secureCredentialReference: "secret-g1",
        maskedSuffix: "••••0001",
        isDefault: true,
        enabled: true,
        priority: 0,
        status: "healthy",
      },
      {
        id: "g-acct-2",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Google Account 02",
        accountIdentity: "Google Account 02",
        projectLabel: "Project 02",
        secureCredentialReference: "secret-g2",
        maskedSuffix: "••••0002",
        isDefault: false,
        enabled: true,
        priority: 1,
        status: "healthy",
      },
    ];

    const adapter = makeAdapter(async function* (secret) {
      if (secret === "secret-g1") {
        yield {
          type: "error",
          errorCategory: "quota-exhausted",
          errorMessage: "Project 01 quota exceeded",
        };
        return;
      }
      yield { type: "text-delta", textDelta: "Served by Google Account 02" };
      yield { type: "done", promptTokens: 10, completionTokens: 6, totalTokens: 16 };
    });

    const events = [];
    for await (const evt of executeRoutedStream({
      mode: "smart",
      messages: [makeMsg("hello")],
      models,
      connections: multiConns,
      adapters: new Map([["google-gemini", adapter]]),
      getSecret: async (ref) => ref,
      baseBackoffMs: 0,
    })) {
      events.push(evt);
    }

    const done = events.find((e) => e.type === "done");
    expect(done?.type).toBe("done");
    if (done?.type === "done") {
      expect(done.fallbackOccurred).toBe(true);
      expect(done.candidate.connection.id).toBe("g-acct-2");
    }
  });

  it("deprioritizes rate-limited connections during active cooldown while preferring healthy backups", () => {
    const now = Date.now();
    const recentFail = new Date(now - 5_000).toISOString();
    const conns: ProviderConnection[] = [
      {
        id: "c-cool",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Default Cooling Down",
        secureCredentialReference: "r1",
        maskedSuffix: "••••1111",
        isDefault: true,
        enabled: true,
        priority: 1,
        status: "rate-limited",
        lastFailedRequestAt: recentFail,
      },
      {
        id: "c-healthy",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Healthy Secondary",
        accountIdentity: "Acct 2",
        secureCredentialReference: "r2",
        maskedSuffix: "••••2222",
        isDefault: false,
        enabled: true,
        priority: 2,
        status: "healthy",
      },
    ];

    expect(isConnectionInCooldown(conns[0]!, now)).toBe(true);
    const ordered = selectEligibleConnections(conns, "google-gemini", undefined, now);
    expect(ordered[0]?.id).toBe("c-healthy");
  });
});
