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
import { getProviderMetadata } from "../providers.registry.ts";

interface OpenAiMessageContentPart {
  type: "text" | "image_url";
  text?: string;
  image_url?: { url: string };
}

interface OpenAiMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAiMessageContentPart[];
}

interface OpenAiStreamChunk {
  choices?: Array<{
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

interface OpenAiModelsResponse {
  data?: Array<{
    id?: string;
    context_length?: number;
    pricing?: { prompt?: string; completion?: string };
  }>;
}

export function toOpenAiMessages(
  request: NormalizedRequest,
  modelInfo?: ModelInfo,
): OpenAiMessage[] {
  const result: OpenAiMessage[] = [];

  for (const msg of request.messages) {
    const hasImages = msg.parts.some((p) => p.type === "image");
    if (hasImages && modelInfo && !modelInfo.vision) {
      throw new ProviderError(
        "unsupported-content",
        `Model "${modelInfo.displayName}" does not support image understanding; image attachments cannot be sent silently.`,
      );
    }

    if (!hasImages) {
      const text = msg.parts
        .map((p) => {
          if (p.type === "text") return p.text;
          if (p.type === "document") {
            return `[Document: ${p.title}${p.pageCount ? ` (${p.pageCount} pages)` : ""}]\n${p.extractedText}`;
          }
          return "";
        })
        .filter(Boolean)
        .join("\n\n");
      if (text) {
        result.push({ role: msg.role, content: text });
      }
      continue;
    }

    const contentParts: OpenAiMessageContentPart[] = [];
    for (const part of msg.parts) {
      if (part.type === "text" && part.text) {
        contentParts.push({ type: "text", text: part.text });
      } else if (part.type === "document") {
        contentParts.push({
          type: "text",
          text: `[Document: ${part.title}]\n${part.extractedText}`,
        });
      } else if (part.type === "image") {
        if (part.dataRef.startsWith("mock://")) {
          throw new ProviderError(
            "unsupported-content",
            "Mock image placeholder cannot be sent to a live API.",
          );
        }
        contentParts.push({ type: "image_url", image_url: { url: part.dataRef } });
      }
    }
    if (contentParts.length > 0) {
      result.push({ role: msg.role, content: contentParts });
    }
  }

  return result;
}

export class OpenAiCompatibleAdapter implements ProviderAdapter {
  public readonly id: string;
  public readonly displayName: string;
  public readonly documentationUrl: string;
  public readonly supportedCapabilities: readonly ModelCapability[] = [
    "text",
    "reasoning",
    "coding",
    "vision",
    "document",
  ];
  private readonly defaultBaseUrl: string;
  private readonly requiresKey: boolean;
  private readonly fetchImpl: typeof fetch;
  private lastHeaderSnapshot: ProviderUsageSnapshot | null = null;

  constructor(providerId: string, fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    const meta = getProviderMetadata(providerId);
    this.id = providerId;
    this.displayName = meta?.displayName ?? providerId;
    this.documentationUrl = meta?.documentationUrl ?? "https://platform.openai.com/docs";
    this.defaultBaseUrl = meta?.defaultBaseUrl ?? "https://api.openai.com/v1";
    this.requiresKey = meta?.requiresKey ?? true;
    this.fetchImpl = fetchImpl;
  }

  private buildHeaders(secret: string): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const trimmed = secret.trim();
    if (trimmed && trimmed !== "local-no-key") {
      headers["Authorization"] = `Bearer ${trimmed}`;
    }
    if (this.id === "openrouter") {
      headers["X-Title"] = "STD QUORA";
    }
    return headers;
  }

  private captureRateLimitHeaders(headers: Headers): void {
    const remReq = headers.get("x-ratelimit-remaining-requests");
    const remTok = headers.get("x-ratelimit-remaining-tokens");
    const resetReq =
      headers.get("x-ratelimit-reset-requests") ?? headers.get("x-ratelimit-reset-tokens");
    if (remReq !== null || remTok !== null || resetReq !== null) {
      this.lastHeaderSnapshot = {
        source: "response-headers",
        remainingRequests: remReq !== null ? Number(remReq) : null,
        remainingTokens: remTok !== null ? Number(remTok) : null,
        resetAt: resetReq,
        lastUpdated: new Date().toISOString(),
      };
    }
  }

  async listModels(secret?: string, baseUrl?: string): Promise<ModelInfo[]> {
    const defaults = VERIFIED_MODEL_CATALOGUE.filter((m) => m.providerId === this.id);
    const trimmed = secret?.trim() ?? "";
    if (this.requiresKey && !trimmed) {
      return defaults;
    }

    const endpointBase = (baseUrl || this.defaultBaseUrl).replace(/\/+$/, "");
    const response = await this.fetchImpl(`${endpointBase}/models`, {
      method: "GET",
      headers: this.buildHeaders(trimmed),
    });
    this.captureRateLimitHeaders(response.headers);

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw classifyHttpError(response.status, text, response.headers.get("retry-after"));
    }

    const payload = (await response.json()) as OpenAiModelsResponse;
    const verifiedAt = new Date().toISOString();
    const mapped: ModelInfo[] = (payload.data ?? [])
      .filter((m) => Boolean(m.id))
      .slice(0, 60)
      .map((raw) => {
        const modelId = raw.id!;
        const known = defaults.find((d) => d.providerModelId === modelId);
        const isFree = modelId.endsWith(":free") || raw.pricing?.prompt === "0";
        return {
          id: known?.id ?? `${this.id}:${modelId}`,
          providerId: this.id,
          providerModelId: modelId,
          displayName: known?.displayName ?? (isFree ? `${modelId} (Free)` : modelId),
          capabilities: known?.capabilities ?? ["text", "coding"],
          contextWindow: raw.context_length ?? known?.contextWindow ?? null,
          maxOutputTokens: known?.maxOutputTokens ?? null,
          streaming: true,
          vision: known?.vision ?? modelId.toLowerCase().includes("vision"),
          imageGeneration: false,
          toolCalling: known?.toolCalling ?? true,
          structuredOutput: known?.structuredOutput ?? true,
          documentationUrl: this.documentationUrl,
          status: "active",
          verifiedAt,
        };
      });

    return mapped.length > 0 ? mapped : defaults;
  }

  async validateConnection(
    connection: ProviderConnection,
    secret: string,
  ): Promise<ValidationResult> {
    const trimmed = secret.trim();
    if (this.requiresKey && !trimmed) {
      return { valid: false, errorCategory: "invalid-key", message: "API key cannot be empty." };
    }

    const endpointBase = (connection.customBaseUrl || this.defaultBaseUrl).replace(/\/+$/, "");
    try {
      const res = await this.fetchImpl(`${endpointBase}/models`, {
        method: "GET",
        headers: this.buildHeaders(trimmed),
      });
      this.captureRateLimitHeaders(res.headers);
      if (res.ok) {
        return { valid: true, message: `Verified via ${this.displayName} API.` };
      }
      const errText = await res.text().catch(() => "");
      const classified = classifyHttpError(res.status, errText, res.headers.get("retry-after"));
      return { valid: false, errorCategory: classified.category, message: classified.message };
    } catch (error) {
      return {
        valid: false,
        errorCategory: "network-timeout",
        message: error instanceof Error ? error.message : `Failed reaching ${this.displayName}.`,
      };
    }
  }

  async *generate(
    request: NormalizedRequest,
    secret: string,
    baseUrl?: string,
  ): AsyncIterable<NormalizedChunk> {
    const modelInfo = VERIFIED_MODEL_CATALOGUE.find(
      (m) => m.providerId === this.id && m.providerModelId === request.modelId,
    );

    let messages: OpenAiMessage[];
    try {
      messages = toOpenAiMessages(request, modelInfo);
    } catch (err) {
      yield {
        type: "error",
        errorCategory: err instanceof ProviderError ? err.category : "invalid-request",
        errorMessage: err instanceof Error ? err.message : "Failed to serialize request.",
      };
      return;
    }

    const endpointBase = (request.customBaseUrl || baseUrl || this.defaultBaseUrl).replace(
      /\/+$/,
      "",
    );
    let response: Response;
    try {
      response = await this.fetchImpl(`${endpointBase}/chat/completions`, {
        method: "POST",
        headers: this.buildHeaders(secret),
        body: JSON.stringify({
          model: request.modelId,
          messages,
          stream: true,
          ...(this.id === "openai" || this.id === "groq" || this.id === "openrouter"
            ? { stream_options: { include_usage: true } }
            : {}),
          ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
          ...(request.maxOutputTokens !== undefined ? { max_tokens: request.maxOutputTokens } : {}),
        }),
        signal: request.signal,
      });
      this.captureRateLimitHeaders(response.headers);
    } catch (error) {
      if (request.signal?.aborted) {
        yield {
          type: "error",
          errorCategory: "cancelled",
          errorMessage: "Generation cancelled by user.",
        };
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
      yield {
        type: "error",
        errorCategory: classified.category,
        errorMessage: classified.message,
      };
      return;
    }

    if (!response.body) {
      yield { type: "error", errorCategory: "unknown", errorMessage: "Empty response stream." };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let usage: { promptTokens?: number; completionTokens?: number; totalTokens?: number } = {};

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
          if (!jsonStr || jsonStr === "[DONE]") continue;
          const parsed = JSON.parse(jsonStr) as OpenAiStreamChunk;
          if (parsed.usage) {
            usage = {
              promptTokens: parsed.usage.prompt_tokens,
              completionTokens: parsed.usage.completion_tokens,
              totalTokens: parsed.usage.total_tokens,
            };
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            yield { type: "text-delta", textDelta: delta };
          }
        }
      }
    } catch (error) {
      if (request.signal?.aborted) {
        yield {
          type: "error",
          errorCategory: "cancelled",
          errorMessage: "Generation cancelled by user.",
        };
        return;
      }
      yield {
        type: "error",
        errorCategory: "network-timeout",
        errorMessage: error instanceof Error ? error.message : "Stream interrupted.",
      };
      return;
    }

    yield { type: "done", ...usage };
  }

  async getUsage(
    _connection: ProviderConnection,
    secret: string,
  ): Promise<ProviderUsageSnapshot | null> {
    if (this.id === "openrouter" && secret.trim()) {
      try {
        const res = await this.fetchImpl("https://openrouter.ai/api/v1/key", {
          method: "GET",
          headers: this.buildHeaders(secret),
        });
        if (res.ok) {
          const json = (await res.json()) as { data?: { limit_remaining?: number | null } };
          return {
            source: "provider-api",
            remainingTokens: json.data?.limit_remaining ?? null,
            lastUpdated: new Date().toISOString(),
          };
        }
      } catch {
        // Ignore and fall back to header snapshot
      }
    }
    return (
      this.lastHeaderSnapshot ?? {
        source: "unavailable",
        remainingRequests: null,
        remainingTokens: null,
        resetAt: null,
        lastUpdated: new Date().toISOString(),
      }
    );
  }
}
