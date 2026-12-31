import { describe, expect, it } from "vitest";
import {
  reorderConnectionPriority,
  selectEligibleConnections,
  validateModelCompatibility,
} from "./index.js";
import type { ModelInfo, NeutralMessage, ProviderConnection } from "@std-quora/shared";

const textOnlyModel: ModelInfo = {
  id: "text-only",
  providerId: "mock",
  providerModelId: "text-only-1",
  displayName: "Text Only 1",
  capabilities: ["text"],
  contextWindow: 4096,
  maxOutputTokens: 1024,
  streaming: true,
  vision: false,
  imageGeneration: false,
  toolCalling: false,
  structuredOutput: false,
  documentationUrl: "https://example.com/docs",
  status: "active",
  verifiedAt: "2026-12-30T00:00:00.000Z",
};

describe("core routing & connection helpers", () => {
  it("warns instead of silently dropping images or exceeding context window", () => {
    const history: NeutralMessage[] = [
      {
        id: "m1",
        conversationId: "c1",
        role: "user",
        createdAt: "2026-12-30T00:00:00.000Z",
        parts: [
          { type: "text", text: "Describe this image" },
          { type: "image", attachmentId: "a1", mimeType: "image/png", dataRef: "ref-1" },
        ],
      },
    ];

    const result = validateModelCompatibility(history, textOnlyModel, 6000);
    expect(result.compatible).toBe(false);
    expect(result.warnings).toHaveLength(2);
  });

  it("reorders connection priorities per provider and filters ineligible connections", () => {
    const conns: ProviderConnection[] = [
      {
        id: "g1",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Primary",
        projectLabel: "proj-a",
        secureCredentialReference: "vault://1",
        maskedSuffix: "••••1111",
        isDefault: false,
        enabled: true,
        priority: 1,
        status: "rate-limited",
      },
      {
        id: "g2",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Backup",
        projectLabel: "proj-b",
        secureCredentialReference: "vault://2",
        maskedSuffix: "••••2222",
        isDefault: false,
        enabled: true,
        priority: 2,
        status: "healthy",
      },
      {
        id: "g3",
        providerId: "google-gemini",
        ownerScope: "local-user",
        label: "Revoked",
        secureCredentialReference: "vault://3",
        maskedSuffix: "••••3333",
        isDefault: false,
        enabled: true,
        priority: 3,
        status: "invalid-key",
      },
    ];

    const reordered = reorderConnectionPriority(conns, "g2", "up");
    expect(reordered.find((c) => c.id === "g2")?.priority).toBe(1);
    expect(reordered.find((c) => c.id === "g1")?.priority).toBe(2);

    const eligible = selectEligibleConnections(reordered, "google-gemini");
    expect(eligible.map((c) => c.id)).toEqual(["g2", "g1"]);
  });
});
