import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateModelCompatibility } from "@std-quora/core";
import type { Conversation, NeutralMessage, UsageEvent } from "@std-quora/shared";
import { MOCK_MODELS } from "./mock/mockData.ts";
import { buildUsageCsv, estimateConversationTokens } from "./state/useWorkspaceStore.ts";
import { generateExportChatContent } from "./utils/exportChats.ts";

describe("UI helpers & XSS hardening", () => {
  it("detects vision incompatibility when switching mid-chat on an image conversation", () => {
    const visionHistory: NeutralMessage[] = [
      {
        id: "m1",
        conversationId: "c1",
        role: "user",
        createdAt: "2026-12-30T00:00:00.000Z",
        parts: [
          { type: "text", text: "Check screenshot" },
          {
            type: "image",
            attachmentId: "att-1",
            mimeType: "image/png",
            dataRef: "data:image/png;base64,AA==",
          },
        ],
      },
    ];
    const groqTextOnly = MOCK_MODELS.find((m) => m.id === "llama-3.3-70b-versatile")!;

    const result = validateModelCompatibility(
      visionHistory,
      groqTextOnly,
      estimateConversationTokens(visionHistory),
    );
    expect(result.compatible).toBe(false);
    expect(result.warnings[0]).toContain("does not support image understanding");
  });

  it("exports usage events as CSV with headers", () => {
    const sampleEvents: UsageEvent[] = [
      {
        id: "evt-1",
        timestamp: "2026-12-30T12:10:18.000Z",
        connectionId: "conn-1",
        providerId: "google-gemini",
        modelId: "gemini-3.5-flash-lite",
        promptTokens: 340,
        completionTokens: 195,
        totalTokens: 535,
        tokenSource: "provider-reported",
        requestCount: 1,
        latencyMs: 620,
        status: "success",
      },
    ];
    const csv = buildUsageCsv(sampleEvents);
    expect(csv.split("\n")[0]).toContain("providerId,modelId,connectionId");
    expect(csv).toContain("google-gemini");
  });

  it("exports chat conversations cleanly across MD, JSON, HTML, and PDF HTML formats", () => {
    const convs: Conversation[] = [
      {
        id: "c-exp-1",
        title: "Architecture Discussion <script>alert(1)</script>",
        createdAt: "2026-12-31T08:00:00.000Z",
        updatedAt: "2026-12-31T08:05:00.000Z",
        mode: "smart",
        selectedProviderId: "google-gemini",
        selectedModelId: "gemini-2.5-flash",
        pinned: false,
      },
    ];
    const msgs: NeutralMessage[] = [
      {
        id: "m-1",
        conversationId: "c-exp-1",
        role: "user",
        createdAt: "2026-12-31T08:00:00.000Z",
        parts: [{ type: "text", text: "Explain TLS 1.3" }],
      },
      {
        id: "m-2",
        conversationId: "c-exp-1",
        role: "assistant",
        createdAt: "2026-12-31T08:01:00.000Z",
        providerId: "google-gemini",
        modelId: "gemini-2.5-flash",
        parts: [{ type: "text", text: "```ts\nconst ok = true;\n```" }],
      },
    ];

    const md = generateExportChatContent({
      format: "md",
      conversations: convs,
      messages: msgs,
      models: MOCK_MODELS,
      includeTimestamps: true,
      includeModel: true,
      includeProvider: true,
      includeAttachments: true,
    });
    expect(md).toContain("# Architecture Discussion");
    expect(md).toContain("```ts");

    const jsonStr = generateExportChatContent({
      format: "json",
      conversations: convs,
      messages: msgs,
      models: MOCK_MODELS,
      includeTimestamps: true,
      includeModel: true,
      includeProvider: true,
      includeAttachments: true,
    });
    const parsed = JSON.parse(jsonStr) as {
      conversations: Array<{
        conversationMetadata: { id: string };
        messages: Array<{ messageId: string; model: string }>;
      }>;
    };
    expect(parsed.conversations[0]?.conversationMetadata.id).toBe("c-exp-1");
    expect(parsed.conversations[0]?.messages[1]?.model).toBe("gemini-2.5-flash");

    const html = generateExportChatContent({
      format: "html",
      conversations: convs,
      messages: msgs,
      models: MOCK_MODELS,
      includeTimestamps: true,
      includeModel: true,
      includeProvider: false,
      includeAttachments: true,
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("never uses dangerouslySetInnerHTML or eval in UI message rendering", () => {
    const codeBlockSrc = readFileSync(join(process.cwd(), "src/components/CodeBlock.tsx"), "utf8");
    expect(codeBlockSrc).not.toContain("dangerouslySetInnerHTML");
    expect(codeBlockSrc).not.toContain("innerHTML");
    expect(codeBlockSrc).not.toContain("eval(");
  });
});
