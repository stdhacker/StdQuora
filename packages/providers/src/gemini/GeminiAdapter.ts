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

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

interface GeminiContentPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiContentPart[];
}

export interface GeminiGenerateBody {
  systemInstruction?: { parts: Array<{ text: string }> };
  contents: GeminiContent[];
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
  };
}

interface GeminiStreamPayload {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

interface GeminiModelsListResponse {
  models?: Array<{
    name?: string;
    displayName?: string;
    inputTokenLimit?: number;
    outputTokenLimit?: number;
    supportedGenerationMethods?: string[];
  }>;
}

function stripDataUrlBase64(dataRef: string): string {
  const commaIdx = dataRef.indexOf(",");
  if (dataRef.startsWith("data:") && commaIdx > -1) {
    return dataRef.slice(commaIdx + 1);
  }
  return dataRef;
}

/**
 * Converts provider-neutral chat history into Gemini `contents` + `systemInstruction`.
 * Never silently drops unsupported attachments.
 */
export function toGeminiRequestBody(
  request: NormalizedRequest,
  modelInfo?: ModelInfo,
): GeminiGenerateBody {
  const systemTexts: string[] = [];
  const contents: GeminiContent[] = [];

  for (const msg of request.messages) {
    if (msg.role === "system") {
      const text = msg.parts
        .filter((p) => p.type === "text")
        .map((p) => p.text)
        .join("\n");
      if (text.trim()) systemTexts.push(text.trim());
      continue;
    }

    const parts: GeminiContentPart[] = [];
    for (const part of msg.parts) {
      if (part.type === "text") {
        if (part.text.length > 0) {
          parts.push({ text: part.text });
        }
      } else if (part.type === "document") {
        parts.push({
          text: `[Document: ${part.title}${part.pageCount ? ` (${part.pageCount} pages)` : ""}]\n${part.extractedText}`,
        });
      } else if (part.type === "image") {
        if (modelInfo && !modelInfo.vision) {
          throw new ProviderError(
            "unsupported-content",
            `Model "${modelInfo.displayName}" does not support image understanding; image attachments cannot be sent silently.`,
          );
        }
        if (part.dataRef.startsWith("mock://")) {
          throw new ProviderError(
            "unsupported-content",
            "Mock image placeholder cannot be sent to live Gemini API; attach a real image file.",
          );
        }
        parts.push({
          inlineData: {
            mimeType: part.mimeType,
            data: stripDataUrlBase64(part.dataRef),
          },
        });
      }
    }

    if (parts.length > 0) {
      contents.push({
        role: msg.role === "assistant" ? "model" : "user",
        parts,
      });
    }
  }

  const body: GeminiGenerateBody = { contents };
  if (systemTexts.length > 0) {
    body.systemInstruction = {
      parts: [{ text: systemTexts.join("\n\n") }],
    };
  }
  if (request.temperature !== undefined || request.maxOutputTokens !== undefined) {
    body.generationConfig = {
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      ...(request.maxOutputTokens !== undefined
        ? { maxOutputTokens: request.maxOutputTokens }
        : {}),
    };
  }

  return body;
}

export class GeminiAdapter implements ProviderAdapter {
  public readonly id = "google-gemini";
  public readonly displayName = "Google Gemini";
  public readonly documentationUrl = "https://ai.google.dev/gemini-api/docs";
  public readonly supportedCapabilities: readonly ModelCapability[] = [
    "text",
    "reasoning",
    "coding",
    "vision",
    "image-generation",
    "document",
  ];

  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this.fetchImpl = fetchImpl;
  }

  async listModels(secret?: string): Promise<ModelInfo[]> {
    const catalogueDefaults = VERIFIED_MODEL_CATALOGUE.filter((m) => m.providerId === this.id);
    if (!secret || !secret.trim()) {
      return catalogueDefaults;
    }

    const response = await this.fetchImpl(`${GEMINI_API_BASE}/models?pageSize=100`, {
      method: "GET",
      headers: {
        "x-goog-api-key": secret.trim(),
      },
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      throw classifyHttpError(response.status, bodyText, response.headers.get("retry-after"));
    }

    const payload = (await response.json()) as GeminiModelsListResponse;
    const verifiedAt = new Date().toISOString();
    const mapped: ModelInfo[] = [];

    for (const raw of payload.models ?? []) {
      const methods = raw.supportedGenerationMethods ?? [];
      if (!methods.includes("generateContent")) continue;
      const modelId = (raw.name ?? "").replace(/^models\//, "");
      if (!modelId) continue;

      const known = catalogueDefaults.find((k) => k.providerModelId === modelId);
      const isImageGen = modelId.includes("image");
      mapped.push({
        id: modelId,
        providerId: this.id,
        providerModelId: modelId,
        displayName: raw.displayName ?? known?.displayName ?? modelId,
        capabilities:
          known?.capabilities ??
          (isImageGen
            ? ["image-generation", "vision", "text"]
            : ["text", "reasoning", "coding", "vision", "document"]),
        contextWindow: raw.inputTokenLimit ?? known?.contextWindow ?? null,
        maxOutputTokens: raw.outputTokenLimit ?? known?.maxOutputTokens ?? null,
        streaming: !isImageGen,
        vision: known?.vision ?? true,
        imageGeneration: isImageGen,
        toolCalling: known?.toolCalling ?? !isImageGen,
        structuredOutput: known?.structuredOutput ?? !isImageGen,
        documentationUrl: this.documentationUrl,
        status: "active",
        verifiedAt,
      });
    }

    return mapped.length > 0 ? mapped : catalogueDefaults;
  }

  async validateConnection(
    _connection: ProviderConnection,
    secret: string,
  ): Promise<ValidationResult> {
    const trimmed = secret.trim();
    if (!trimmed) {
      return {
        valid: false,
        errorCategory: "invalid-key",
        message: "API key cannot be empty.",
      };
    }

    try {
      const response = await this.fetchImpl(`${GEMINI_API_BASE}/models?pageSize=1`, {
        method: "GET",
        headers: {
          "x-goog-api-key": trimmed,
        },
      });

      if (response.ok) {
        return { valid: true, message: "Verified via Google Gemini Models API." };
      }

      const bodyText = await response.text().catch(() => "");
      const classified = classifyHttpError(
        response.status,
        bodyText,
        response.headers.get("retry-after"),
      );
      return {
        valid: false,
        errorCategory: classified.category,
        message: classified.message,
      };
    } catch (error) {
      return {
        valid: false,
        errorCategory: "network-timeout",
        message: error instanceof Error ? error.message : "Network error reaching Gemini API.",
      };
    }
  }

  async *generate(request: NormalizedRequest, secret: string): AsyncIterable<NormalizedChunk> {
    const modelInfo = VERIFIED_MODEL_CATALOGUE.find(
      (m) => m.providerId === this.id && m.providerModelId === request.modelId,
    );

    let body: GeminiGenerateBody;
    try {
      body = toGeminiRequestBody(request, modelInfo);
    } catch (err) {
      const category = err instanceof ProviderError ? err.category : "invalid-request";
      yield {
        type: "error",
        errorCategory: category,
        errorMessage: err instanceof Error ? err.message : "Failed to serialize request.",
      };
      return;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(
        `${GEMINI_API_BASE}/models/${encodeURIComponent(request.modelId)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": secret.trim(),
          },
          body: JSON.stringify(body),
          signal: request.signal,
        },
      );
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
      yield {
        type: "error",
        errorCategory: "unknown",
        errorMessage: "Gemini response stream body was empty.",
      };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let lastUsage: {
      promptTokens?: number;
      completionTokens?: number;
      totalTokens?: number;
    } = {};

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

          const parsed = JSON.parse(jsonStr) as GeminiStreamPayload;
          if (parsed.promptFeedback?.blockReason) {
            yield {
              type: "error",
              errorCategory: "content-refusal",
              errorMessage: `Blocked by Gemini safety policy (${parsed.promptFeedback.blockReason}).`,
            };
            return;
          }

          if (parsed.usageMetadata) {
            lastUsage = {
              promptTokens: parsed.usageMetadata.promptTokenCount,
              completionTokens: parsed.usageMetadata.candidatesTokenCount,
              totalTokens: parsed.usageMetadata.totalTokenCount,
            };
          }

          const candidate = parsed.candidates?.[0];
          const textDelta = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
          if (textDelta) {
            yield { type: "text-delta", textDelta };
          }
          if (candidate?.finishReason === "SAFETY") {
            yield {
              type: "error",
              errorCategory: "content-refusal",
              errorMessage: "Response stopped due to provider safety policy.",
            };
            return;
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

    yield {
      type: "done",
      ...lastUsage,
    };
  }

  async generateImage(
    request: { modelId: string; prompt: string; signal?: AbortSignal },
    secret: string,
  ): Promise<{
    mimeType: string;
    base64Data: string;
    caption?: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  }> {
    const response = await this.fetchImpl(
      `${GEMINI_API_BASE}/models/${encodeURIComponent(request.modelId)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": secret.trim(),
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
          },
        }),
        signal: request.signal,
      },
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw classifyHttpError(response.status, errText, response.headers.get("retry-after"));
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
      promptFeedback?: { blockReason?: string };
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    if (payload.promptFeedback?.blockReason) {
      throw new ProviderError(
        "content-refusal",
        `Image request blocked by safety policy (${payload.promptFeedback.blockReason}).`,
      );
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((p) => p.inlineData?.data);
    if (!imagePart?.inlineData?.data) {
      throw new ProviderError(
        "invalid-request",
        "Model did not return an image payload. Ensure an image-generation model is selected.",
      );
    }

    const caption = parts
      .filter((p) => typeof p.text === "string" && p.text.trim().length > 0)
      .map((p) => p.text)
      .join("\n")
      .trim();

    return {
      mimeType: imagePart.inlineData.mimeType ?? "image/png",
      base64Data: imagePart.inlineData.data,
      ...(caption ? { caption } : {}),
      promptTokens: payload.usageMetadata?.promptTokenCount,
      completionTokens: payload.usageMetadata?.candidatesTokenCount,
      totalTokens: payload.usageMetadata?.totalTokenCount,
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
