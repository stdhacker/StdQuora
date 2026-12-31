import { describe, expect, it } from "vitest";
import { APP_CONFIG, NeutralMessageSchema, maskApiKey } from "./index.js";

describe("shared baseline", () => {
  it("exposes centralized STD QUORA app config", () => {
    expect(APP_CONFIG.name).toBe("STD QUORA");
    expect(APP_CONFIG.webBasePath).toBe("/StdQuora/");
    expect(APP_CONFIG.sharedGatewayEnabledByDefault).toBe(false);
  });

  it("masks API keys without leaking prefix or full secret", () => {
    expect(maskApiKey("AIzaSyDummyExampleKey1234")).toBe("••••1234");
    expect(maskApiKey("short")).toBe("••••");
  });

  it("validates provider-neutral messages", () => {
    const parsed = NeutralMessageSchema.parse({
      id: "msg-1",
      conversationId: "conv-1",
      role: "assistant",
      parts: [{ type: "text", text: "Hello from STD QUORA" }],
      createdAt: "2026-12-30T14:30:00.000Z",
      providerId: "google-gemini",
      modelId: "gemini-2.5-flash",
    });
    expect(parsed.providerId).toBe("google-gemini");
  });
});
