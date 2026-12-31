import { describe, expect, it } from "vitest";
import type { ProviderConnection } from "@std-quora/shared";
import { evaluateConnectionPolicyNotice } from "./policies.ts";

describe("provider connection policies", () => {
  const existing: ProviderConnection[] = [
    {
      id: "c1",
      providerId: "google-gemini",
      ownerScope: "local-user",
      label: "Gemini Personal",
      projectLabel: "my-gcp-project",
      secureCredentialReference: "vault://gemini/1",
      maskedSuffix: "••••1234",
      isDefault: true,
      enabled: true,
      priority: 1,
      status: "healthy",
    },
  ];

  it("warns when two Gemini connections use the same project label", () => {
    const notice = evaluateConnectionPolicyNotice(existing, "google-gemini", "MY-GCP-PROJECT");
    expect(notice).toContain("same project");
  });

  it("surfaces project-level quota policy when adding a second Gemini connection", () => {
    const notice = evaluateConnectionPolicyNotice(existing, "google-gemini", "second-project");
    expect(notice).toContain("per Google Cloud / AI Studio project");
  });
});
