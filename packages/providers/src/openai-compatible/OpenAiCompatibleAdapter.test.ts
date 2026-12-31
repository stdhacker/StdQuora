import { describe, expect, it } from "vitest";
import { AnthropicAdapter } from "../anthropic/AnthropicAdapter.ts";
import { createDefaultAdapters, VERIFIED_MODEL_CATALOGUE } from "../index.ts";
import { OpenAiCompatibleAdapter, toOpenAiMessages } from "./OpenAiCompatibleAdapter.ts";

describe("OpenAiCompatibleAdapter & Multi-Provider Registry", () => {
  it("registers all 11 providers including Gemini, Groq, OpenRouter, Mistral, and FreeLLMAPI", () => {
    const adapters = createDefaultAdapters();
    expect(adapters.has("google-gemini")).toBe(true);
    expect(adapters.has("groq")).toBe(true);
    expect(adapters.has("openrouter")).toBe(true);
    expect(adapters.has("mistral")).toBe(true);
    expect(adapters.has("freellmapi")).toBe(true);
    expect(adapters.has("openai")).toBe(true);
    expect(adapters.has("anthropic")).toBe(true);
    expect(adapters.has("cerebras")).toBe(true);
    expect(adapters.has("cohere")).toBe(true);
    expect(adapters.has("deepseek")).toBe(true);
    expect(adapters.has("ollama")).toBe(true);
  });

  it("blocks sending images silently to a text-only model", () => {
    const textOnly = VERIFIED_MODEL_CATALOGUE.find((m) => m.providerId === "groq" && !m.vision);
    expect(textOnly).toBeDefined();
    expect(() =>
      toOpenAiMessages(
        {
          modelId: textOnly!.providerModelId,
          messages: [
            {
              id: "m1",
              conversationId: "conv-1",
              role: "user",
              parts: [
                { type: "text", text: "What is in this?" },
                {
                  type: "image",
                  attachmentId: "att-1",
                  mimeType: "image/png",
                  dataRef: "data:image/png;base64,AA==",
                },
              ],
              createdAt: new Date().toISOString(),
            },
          ],
        },
        textOnly,
      ),
    ).toThrow(/does not support image understanding/i);
  });

  it("streams SSE deltas and captures rate-limit headers from Groq/OpenRouter", async () => {
    const ssePayload = [
      'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"world"}}],"usage":{"prompt_tokens":10,"completion_tokens":2,"total_tokens":12}}\n\n',
      "data: [DONE]\n\n",
    ].join("");

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/chat/completions")) {
        return new Response(ssePayload, {
          status: 200,
          headers: {
            "content-type": "text/event-stream",
            "x-ratelimit-remaining-requests": "99",
            "x-ratelimit-remaining-tokens": "7988",
            "x-ratelimit-reset-requests": "6s",
          },
        });
      }
      return new Response("{}", { status: 404 });
    };

    const adapter = new OpenAiCompatibleAdapter("groq", mockFetch);
    const chunks = [];
    for await (const chunk of adapter.generate(
      {
        modelId: "llama-3.1-8b-instant",
        messages: [
          {
            id: "m1",
            conversationId: "conv-1",
            role: "user",
            parts: [{ type: "text", text: "Hi" }],
            createdAt: new Date().toISOString(),
          },
        ],
      },
      "test-secret",
    )) {
      chunks.push(chunk);
    }

    expect(
      chunks
        .filter((c) => c.type === "text-delta")
        .map((c) => c.textDelta)
        .join(""),
    ).toBe("Hello world");
    const done = chunks.find((c) => c.type === "done");
    expect(done?.totalTokens).toBe(12);

    const usage = await adapter.getUsage(
      {
        id: "conn-1",
        providerId: "groq",
        ownerScope: "local-user",
        label: "Groq Personal",
        secureCredentialReference: "ref",
        maskedSuffix: "1234",
        isDefault: true,
        enabled: true,
        priority: 1,
        status: "healthy",
      },
      "test-secret",
    );
    expect(usage?.remainingRequests).toBe(99);
    expect(usage?.remainingTokens).toBe(7988);
  });

  it("supports custom base URL for FreeLLMAPI without requiring an API key", async () => {
    let seenUrl = "";
    const mockFetch: typeof fetch = async (input) => {
      seenUrl = String(input);
      return new Response(JSON.stringify({ data: [{ id: "local-free-router" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const adapter = new OpenAiCompatibleAdapter("freellmapi", mockFetch);
    const validation = await adapter.validateConnection(
      {
        id: "conn-free",
        providerId: "freellmapi",
        ownerScope: "local-user",
        label: "My FreeLLMAPI",
        customBaseUrl: "http://127.0.0.1:9001/v1/",
        secureCredentialReference: "ref",
        maskedSuffix: "none",
        isDefault: true,
        enabled: true,
        priority: 1,
        status: "unknown",
      },
      "",
    );

    expect(validation.valid).toBe(true);
    expect(seenUrl).toBe("http://127.0.0.1:9001/v1/models");
  });

  it("constructs AnthropicAdapter cleanly", () => {
    const adapter = new AnthropicAdapter();
    expect(adapter.id).toBe("anthropic");
  });
});
