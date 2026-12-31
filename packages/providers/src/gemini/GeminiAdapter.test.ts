import { describe, expect, it, vi } from "vitest";
import type { ModelInfo, NeutralMessage, ProviderConnection } from "@std-quora/shared";
import { GeminiAdapter, toGeminiRequestBody } from "./GeminiAdapter.ts";

function sseResponse(events: unknown[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const evt of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`));
      }
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

const dummyConnection: ProviderConnection = {
  id: "conn-1",
  providerId: "google-gemini",
  ownerScope: "local-user",
  label: "Gemini Personal",
  secureCredentialReference: "vault://gemini/1",
  maskedSuffix: "••••1234",
  isDefault: true,
  enabled: true,
  priority: 1,
  status: "unknown",
};

describe("GeminiAdapter", () => {
  it("converts provider-neutral history including system, assistant, and document parts", () => {
    const messages: NeutralMessage[] = [
      {
        id: "m0",
        conversationId: "c1",
        role: "system",
        createdAt: "2026-12-30T00:00:00.000Z",
        parts: [{ type: "text", text: "Be concise." }],
      },
      {
        id: "m1",
        conversationId: "c1",
        role: "user",
        createdAt: "2026-12-30T00:01:00.000Z",
        parts: [
          { type: "text", text: "Check this doc" },
          {
            type: "document",
            attachmentId: "d1",
            title: "spec.md",
            extractedText: "Zero secrets in frontend.",
          },
        ],
      },
      {
        id: "m2",
        conversationId: "c1",
        role: "assistant",
        createdAt: "2026-12-30T00:02:00.000Z",
        parts: [{ type: "text", text: "Confirmed." }],
      },
    ];

    const body = toGeminiRequestBody({ modelId: "gemini-3.5-flash-lite", messages });
    expect(body.systemInstruction?.parts[0]?.text).toBe("Be concise.");
    expect(body.contents).toHaveLength(2);
    expect(body.contents[0]?.role).toBe("user");
    expect(body.contents[1]?.role).toBe("model");
  });

  it("refuses to silently drop images on a non-vision model", () => {
    const nonVision: ModelInfo = {
      id: "text-only",
      providerId: "google-gemini",
      providerModelId: "text-only",
      displayName: "Text Only",
      capabilities: ["text"],
      contextWindow: 8192,
      maxOutputTokens: 2048,
      streaming: true,
      vision: false,
      imageGeneration: false,
      toolCalling: false,
      structuredOutput: false,
      documentationUrl: "https://ai.google.dev",
      status: "active",
      verifiedAt: "2026-12-30T00:00:00.000Z",
    };

    expect(() =>
      toGeminiRequestBody(
        {
          modelId: "text-only",
          messages: [
            {
              id: "m1",
              conversationId: "c1",
              role: "user",
              createdAt: "2026-12-30T00:00:00.000Z",
              parts: [
                {
                  type: "image",
                  attachmentId: "img1",
                  mimeType: "image/png",
                  dataRef: "data:image/png;base64,AAAA",
                },
              ],
            },
          ],
        },
        nonVision,
      ),
    ).toThrow(/does not support image understanding/);
  });

  it("validates connections using x-goog-api-key header and classifies 401/429", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response("API key not valid", { status: 403 }))
      .mockResolvedValueOnce(
        new Response("Rate limit exceeded", { status: 429, headers: { "retry-after": "15" } }),
      );

    const adapter = new GeminiAdapter(fetchMock);
    const ok = await adapter.validateConnection(dummyConnection, "AIzaTestKey1234");
    expect(ok.valid).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).not.toContain("AIzaTestKey1234");

    const invalid = await adapter.validateConnection(dummyConnection, "bad-key");
    expect(invalid.valid).toBe(false);
    expect(invalid.errorCategory).toBe("invalid-key");

    const limited = await adapter.validateConnection(dummyConnection, "AIzaTestKey1234");
    expect(limited.valid).toBe(false);
    expect(limited.errorCategory).toBe("rate-limit");
  });

  it("streams SSE text deltas and extracts provider-reported usageMetadata", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      sseResponse([
        { candidates: [{ content: { parts: [{ text: "Hello " }] } }] },
        {
          candidates: [{ content: { parts: [{ text: "world!" }] }, finishReason: "STOP" }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
        },
      ]),
    );

    const adapter = new GeminiAdapter(fetchMock);
    const chunks = [];
    for await (const chunk of adapter.generate(
      {
        modelId: "gemini-3.5-flash-lite",
        messages: [
          {
            id: "m1",
            conversationId: "c1",
            role: "user",
            createdAt: "2026-12-30T00:00:00.000Z",
            parts: [{ type: "text", text: "Hi" }],
          },
        ],
      },
      "AIzaTestKey1234",
    )) {
      chunks.push(chunk);
    }

    expect(
      chunks
        .filter((c) => c.type === "text-delta")
        .map((c) => c.textDelta)
        .join(""),
    ).toBe("Hello world!");
    const done = chunks.find((c) => c.type === "done");
    expect(done?.promptTokens).toBe(10);
    expect(done?.completionTokens).toBe(5);
    expect(done?.totalTokens).toBe(15);
  });

  it("surfaces content-policy refusals without retrying or masquerading as outage", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sseResponse([{ promptFeedback: { blockReason: "SAFETY" } }]));
    const adapter = new GeminiAdapter(fetchMock);
    const chunks = [];
    for await (const chunk of adapter.generate(
      {
        modelId: "gemini-3.5-flash-lite",
        messages: [
          {
            id: "m1",
            conversationId: "c1",
            role: "user",
            createdAt: "2026-12-30T00:00:00.000Z",
            parts: [{ type: "text", text: "blocked" }],
          },
        ],
      },
      "AIzaTestKey1234",
    )) {
      chunks.push(chunk);
    }

    expect(chunks[0]?.type).toBe("error");
    expect(chunks[0]?.errorCategory).toBe("content-refusal");
  });

  it("extracts inlineData from Gemini image generation responses", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: "Generated desk concept" },
                  { inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 256, totalTokenCount: 268 },
        }),
        { status: 200 },
      ),
    );

    const adapter = new GeminiAdapter(fetchMock);
    const img = await adapter.generateImage(
      { modelId: "gemini-3-pro-image-preview", prompt: "Minimal desk" },
      "AIzaTestKey1234",
    );
    expect(img.mimeType).toBe("image/png");
    expect(img.base64Data).toBe("iVBORw0KGgo=");
    expect(img.caption).toBe("Generated desk concept");
    expect(img.totalTokens).toBe(268);
  });
});
