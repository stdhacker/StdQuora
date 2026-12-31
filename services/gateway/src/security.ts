import { z } from "zod";

export interface GatewayEnv {
  SHARED_GATEWAY_ENABLED?: string;
  APP_ORIGIN?: string;
  SESSION_SIGNING_SECRET?: string;
  GEMINI_DEFAULT_API_KEY?: string;
  GLOBAL_DAILY_REQUEST_LIMIT?: string;
  PER_USER_DAILY_REQUEST_LIMIT?: string;
  MAX_REQUEST_BODY_BYTES?: string;
}

export const GatewayChatRequestSchema = z.object({
  providerId: z.enum(["google-gemini"]),
  modelId: z.string().min(1).max(120),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        text: z.string().min(1).max(32000),
      }),
    )
    .min(1)
    .max(50),
  maxOutputTokens: z.number().int().positive().max(8192).optional(),
});
export type GatewayChatRequest = z.infer<typeof GatewayChatRequestSchema>;

export function parseAllowedOrigins(appOriginEnv?: string): string[] {
  if (!appOriginEnv) return [];
  return appOriginEnv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isOriginAllowed(origin: string | null, appOriginEnv?: string): boolean {
  const allowed = parseAllowedOrigins(appOriginEnv);
  if (allowed.length === 0) {
    // Reject cross-origin requests unless APP_ORIGIN is explicitly configured.
    return origin === null;
  }
  if (!origin) return true;
  return allowed.includes(origin);
}

export function buildCorsHeaders(origin: string | null, appOriginEnv?: string): Headers {
  const headers = new Headers();
  if (origin && isOriginAllowed(origin, appOriginEnv)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
  return headers;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSessionToken(
  subjectId: string,
  secret: string,
  ttlSeconds = 3600,
  nowMs = Date.now(),
): Promise<string> {
  const payload = JSON.stringify({
    sub: subjectId,
    exp: Math.floor(nowMs / 1000) + ttlSeconds,
  });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
  nowMs = Date.now(),
): Promise<{ valid: boolean; subjectId?: string }> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false };
  }
  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(parts[1]);
    const validSig = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(parts[0]),
    );
    if (!validSig) return { valid: false };

    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0]))) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || !decoded.exp || decoded.exp < Math.floor(nowMs / 1000)) {
      return { valid: false };
    }
    return { valid: true, subjectId: decoded.sub };
  } catch {
    return { valid: false };
  }
}

export class DailyRateLimiter {
  private readonly perSubject = new Map<string, { date: string; count: number }>();
  private globalState = { date: "", count: 0 };

  checkAndIncrement(
    subjectKey: string,
    perUserLimit: number,
    globalLimit: number,
    nowIso = new Date().toISOString(),
  ): { allowed: boolean; reason?: string } {
    const date = nowIso.slice(0, 10);
    if (this.globalState.date !== date) {
      this.globalState = { date, count: 0 };
      this.perSubject.clear();
    }

    if (this.globalState.count >= globalLimit) {
      return { allowed: false, reason: "Global daily shared gateway capacity reached." };
    }

    const curr = this.perSubject.get(subjectKey);
    const currentCount = curr && curr.date === date ? curr.count : 0;
    if (currentCount >= perUserLimit) {
      return { allowed: false, reason: "Per-user daily shared request limit reached." };
    }

    this.globalState.count += 1;
    this.perSubject.set(subjectKey, { date, count: currentCount + 1 });
    return { allowed: true };
  }
}

export function resolveSharedApiKey(providerId: string, env: GatewayEnv): string | null {
  if (providerId === "google-gemini") {
    return env.GEMINI_DEFAULT_API_KEY?.trim() || null;
  }
  return null;
}

export function redactPotentialSecret(text: string, secret: string | null): string {
  if (!secret) return text;
  return text.split(secret).join("[REDACTED]");
}
