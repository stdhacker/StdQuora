export type ProviderErrorCategory =
  | "invalid-key"
  | "auth-failed"
  | "rate-limit"
  | "quota-exhausted"
  | "provider-outage"
  | "network-timeout"
  | "invalid-request"
  | "content-refusal"
  | "unsupported-content"
  | "cancelled"
  | "unknown";

export class ProviderError extends Error {
  public readonly category: ProviderErrorCategory;
  public readonly statusCode?: number;
  public readonly retryAfterSeconds?: number;

  constructor(
    category: ProviderErrorCategory,
    message: string,
    options?: { statusCode?: number; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = "ProviderError";
    this.category = category;
    this.statusCode = options?.statusCode;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000));
  }
  return undefined;
}

export function classifyHttpError(
  status: number,
  bodyText: string,
  retryAfterHeader: string | null = null,
): ProviderError {
  const lower = bodyText.toLowerCase();
  const retryAfterSeconds = parseRetryAfter(retryAfterHeader);

  if (
    (status === 400 || status === 403) &&
    (lower.includes("api key") || lower.includes("api_key_invalid"))
  ) {
    return new ProviderError("invalid-key", "Invalid API key rejected by provider.", {
      statusCode: status,
    });
  }

  if (status === 401 || status === 403) {
    return new ProviderError(
      status === 403 ? "auth-failed" : "invalid-key",
      status === 403
        ? "Authentication failed (HTTP 403): permission or billing restricted."
        : "Invalid API key (HTTP 401): check your credentials.",
      { statusCode: status },
    );
  }

  if (status === 429) {
    const isDailyQuota = lower.includes("quota") && !lower.includes("per minute");
    return new ProviderError(
      isDailyQuota ? "quota-exhausted" : "rate-limit",
      isDailyQuota
        ? "Provider quota exhausted for this project."
        : "Provider rate limit reached. Wait before retrying.",
      { statusCode: status, retryAfterSeconds },
    );
  }

  if (status >= 500) {
    return new ProviderError(
      "provider-outage",
      `Provider temporarily unavailable (HTTP ${status}).`,
      {
        statusCode: status,
        retryAfterSeconds,
      },
    );
  }

  if (status === 400 || status === 404) {
    return new ProviderError("invalid-request", `Provider rejected request (HTTP ${status}).`, {
      statusCode: status,
    });
  }

  return new ProviderError("unknown", `Unexpected provider error (HTTP ${status}).`, {
    statusCode: status,
  });
}
