import type { ModelCapability, ModelInfo, ProviderConnection } from "@std-quora/shared";
import { VERIFIED_MODEL_CATALOGUE } from "../catalogue.ts";
import { classifyHttpError, ProviderError } from "../errors.ts";
import type {
  NormalizedChunk,
  NormalizedRequest,
  ProviderAdapter,
  ProviderUsageSnapshot,
  ValidationResult,
} from "../index.ts";

const ANTHROPIC_API_BASE = "https://api.anthropic.com/v1";

interface AnthropicContentBlock {
  type: "text" | "image";
  text?: string;
  source?: {
    type: "base64";
    media_type: string;
    data: string;
  };
}

interface AnthropicStreamEvent {
  type?: string;
  delta?: { text?: string };
  usage?: { input_tokens?: number; output_tokens?: number };
}

export class AnthropicAdapter implements ProviderAdapter {
  public readonly id = "anthropic";
  public readonly displayName = "Anthropic (Claude)";
  public readonly documentationUrl = "https://docs.anthropic.com";
  public readonly supportedCapabilities: readonly ModelCapability[] = [
    "text",
    "reasoning",
    "coding",
    "vision",
    "document",
  ];
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this.fetchImpl = fetchImpl;
  }

  private headers(secret: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "x-api-key": secret.trim(),
      "anthropic-version": "2023-06-01",
      ...(typeof window !== "undefined"
        ? { "anthropic-dangerous-direct-browser-access": "true" }
        : {}),
    };
  }

  async listModels(): Promise<ModelInfo[]> {
    return VERIFIED_MODEL_CATALOGUE.filter((m) => m.providerId === this.id);
  }

  async validateConnection(
    _connection: ProviderConnection,
    secret: string,
  ): Promise<ValidationResult> {
    const trimmed = secret.trim();
    if (!trimmed) {
      return { valid: false, errorCategory: "invalid-key", message: "API key cannot be empty." };
    }
    try {
      const res = await this.fetchImpl(`${ANTHROPIC_API_BASE}/models?limit=1`, {
        method: "GET",
        headers: this.headers(trimmed),
      });
      if (res.ok) {
        return { valid: true, message: "Verified via Anthropic Models API." };
      }
      const errText = await res.text().catch(() => "");
      const classified = classifyHttpError(res.status, errText, res.headers.get("retry-after"));
      return { valid: false, errorCategory: classified.category, message: classified.message };
    } catch (error) {
      return {
        valid: false,
        errorCategory: "network-timeout",
        message: error instanceof Error ? error.message : "Failed reaching Anthropic API.",
      };
    }
  }

  async *generate(request: NormalizedRequest, secret: string): AsyncIterable<NormalizedChunk> {
    const modelInfo = VERIFIED_MODEL_CATALOGUE.find(
      (m) => m.providerId === this.id && m.providerModelId === request.modelId,
    );

    const systemParts: string[] = [];
    const messages: Array<{ role: "user" | "assistant"; content: AnthropicContentBlock[] }> = [];

    for (const msg of request.messages) {
      if (msg.role === "system") {
        systemParts.push(
          msg.parts
            .filter((p) => p.type === "text")
            .map((p) => p.text)
            .join("\n"),
        );
        continue;
      }

      const content: AnthropicContentBlock[] = [];
      for (const part of msg.parts) {
        if (part.type === "text" && part.text) {
          content.push({ type: "text", text: part.text });
        } else if (part.type === "document") {
          content.push({
            type: "text",
            text: `[Document: ${part.title}]\n${part.extractedText}`,
          });
        } else if (part.type === "image") {
          if (modelInfo && !modelInfo.vision) {
            throw new ProviderError(
              "unsupported-content",
              `Model "${modelInfo.displayName}" does not support image understanding.`,
            );
          }
          if (part.dataRef.startsWith("mock://")) {
            yield {
              type: "error",
              errorCategory: "unsupported-content",
              errorMessage: "Mock image placeholder cannot be sent to live Anthropic API.",
            };
            return;
          }
          const commaIdx = part.dataRef.indexOf(",");
          const base64 = commaIdx > -1 ? part.dataRef.slice(commaIdx + 1) : part.dataRef;
          content.push({
            type: "image",
            source: { type: "base64", media_type: part.mimeType, data: base64 },
          });
        }
      }
      if (content.length > 0) {
        messages.push({ role: msg.role, content });
      }
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${ANTHROPIC_API_BASE}/messages`, {
        method: "POST",
        headers: this.headers(secret),
        body: JSON.stringify({
          model: request.modelId,
          max_tokens: request.maxOutputTokens ?? 2048,
          stream: true,
          ...(systemParts.length > 0 ? { system: systemParts.join("\n\n") } : {}),
          messages,
        }),
        signal: request.signal,
      });
    } catch (error) {
      if (request.signal?.aborted) {
        yield { type: "error", errorCategory: "cancelled", errorMessage: "Generation cancelled." };
        return;
      }
      yield {
        type: "error",
        errorCategory: "network-timeout",
        errorMessage: error instanceof Error ? error.message : "Network request failed.",
      };
      return;
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      const classified = classifyHttpError(
        response.status,
        errText,
        response.headers.get("retry-after"),
      );
      yield { type: "error", errorCategory: classified.category, errorMessage: classified.message };
      return;
    }

    if (!response.body) {
      yield { type: "error", errorCategory: "unknown", errorMessage: "Empty stream body." };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          const evt = JSON.parse(jsonStr) as AnthropicStreamEvent;
          if (evt.type === "content_block_delta" && evt.delta?.text) {
            yield { type: "text-delta", textDelta: evt.delta.text };
          } else if (evt.type === "message_start" && evt.usage) {
            promptTokens = evt.usage.input_tokens;
          } else if (evt.type === "message_delta" && evt.usage) {
            completionTokens = evt.usage.output_tokens;
          }
        }
      }
    } catch (error) {
      if (request.signal?.aborted) {
        yield { type: "error", errorCategory: "cancelled", errorMessage: "Generation cancelled." };
        return;
      }
      yield {
        type: "error",
        errorCategory: "network-timeout",
        errorMessage: error instanceof Error ? error.message : "Stream interrupted.",
      };
      return;
    }

    yield {
      type: "done",
      promptTokens,
      completionTokens,
      totalTokens:
        promptTokens !== undefined || completionTokens !== undefined
          ? (promptTokens ?? 0) + (completionTokens ?? 0)
          : undefined,
    };
  }

  async getUsage(): Promise<ProviderUsageSnapshot> {
    return {
      source: "unavailable",
      remainingRequests: null,
      remainingTokens: null,
      resetAt: null,
      lastUpdated: new Date().toISOString(),
    };
  }
}
