import { APP_CONFIG } from "@std-quora/shared";
import {
  buildCorsHeaders,
  DailyRateLimiter,
  GatewayChatRequestSchema,
  isOriginAllowed,
  redactPotentialSecret,
  resolveSharedApiKey,
  signSessionToken,
  verifySessionToken,
  type GatewayEnv,
} from "./security.ts";

export { type GatewayEnv } from "./security.ts";

const defaultLimiter = new DailyRateLimiter();

function jsonWithHeaders(body: unknown, status: number, headers: Headers): Response {
  const merged = new Headers(headers);
  merged.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers: merged });
}

export async function handleGatewayRequest(
  request: Request,
  env: GatewayEnv,
  options?: {
    limiter?: DailyRateLimiter;
    fetchImpl?: typeof fetch;
  },
): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const corsHeaders = buildCorsHeaders(origin, env.APP_ORIGIN);
  const limiter = options?.limiter ?? defaultLimiter;
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch.bind(globalThis);

  if (request.method === "OPTIONS") {
    if (!isOriginAllowed(origin, env.APP_ORIGIN)) {
      return jsonWithHeaders({ error: "origin_forbidden" }, 403, corsHeaders);
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (url.pathname === "/health") {
    const enabled = env.SHARED_GATEWAY_ENABLED === "true";
    return jsonWithHeaders(
      {
        service: `${APP_CONFIG.slug}-gateway`,
        appName: APP_CONFIG.name,
        status: "ok",
        sharedKeysEnabled: enabled,
        mode: enabled ? "shared-gateway-active" : "byok-only-v0.1.0",
      },
      200,
      corsHeaders,
    );
  }

  // Kill switch: shared gateway endpoints are closed unless explicitly enabled.
  if (env.SHARED_GATEWAY_ENABLED !== "true") {
    return jsonWithHeaders(
      {
        error: "shared_gateway_disabled",
        message: `${APP_CONFIG.name} v0.1.0 runs in BYOK-only mode; shared server keys are disabled.`,
      },
      503,
      corsHeaders,
    );
  }

  if (!isOriginAllowed(origin, env.APP_ORIGIN)) {
    return jsonWithHeaders(
      { error: "origin_forbidden", message: "Origin not allowlisted by APP_ORIGIN." },
      403,
      corsHeaders,
    );
  }

  if (url.pathname === "/v1/session" && request.method === "POST") {
    const signingSecret = env.SESSION_SIGNING_SECRET?.trim();
    if (!signingSecret) {
      return jsonWithHeaders(
        { error: "gateway_misconfigured", message: "Session signing is not configured." },
        503,
        corsHeaders,
      );
    }
    const clientIp = request.headers.get("CF-Connecting-IP") ?? "anonymous";
    const subjectId = `anon-${clientIp}`;
    const token = await signSessionToken(subjectId, signingSecret, 3600);
    return jsonWithHeaders({ token, expiresInSeconds: 3600 }, 200, corsHeaders);
  }

  if (url.pathname === "/v1/chat/stream" && request.method === "POST") {
    const signingSecret = env.SESSION_SIGNING_SECRET?.trim();
    if (!signingSecret) {
      return jsonWithHeaders({ error: "gateway_misconfigured" }, 503, corsHeaders);
    }

    const authHeader = request.headers.get("Authorization") ?? "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifySessionToken(bearer, signingSecret);
    if (!verified.valid || !verified.subjectId) {
      return jsonWithHeaders(
        { error: "unauthorized", message: "Valid short-lived session token required." },
        401,
        corsHeaders,
      );
    }

    const maxBytes = Number(env.MAX_REQUEST_BODY_BYTES ?? 1048576);
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > maxBytes) {
      return jsonWithHeaders(
        { error: "payload_too_large", message: "Request body exceeds MAX_REQUEST_BODY_BYTES." },
        413,
        corsHeaders,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return jsonWithHeaders({ error: "invalid_json" }, 400, corsHeaders);
    }

    const validated = GatewayChatRequestSchema.safeParse(parsedJson);
    if (!validated.success) {
      return jsonWithHeaders(
        { error: "invalid_request", issues: validated.error.issues.map((i) => i.message) },
        400,
        corsHeaders,
      );
    }

    const perUserLimit = Number(env.PER_USER_DAILY_REQUEST_LIMIT ?? 25);
    const globalLimit = Number(env.GLOBAL_DAILY_REQUEST_LIMIT ?? 500);
    const ip = request.headers.get("CF-Connecting-IP") ?? verified.subjectId;
    const rateDecision = limiter.checkAndIncrement(
      `${verified.subjectId}:${ip}`,
      perUserLimit,
      globalLimit,
    );
    if (!rateDecision.allowed) {
      const rateHeaders = new Headers(corsHeaders);
      rateHeaders.set("Retry-After", "3600");
      return jsonWithHeaders(
        { error: "rate_limited", message: rateDecision.reason },
        429,
        rateHeaders,
      );
    }

    const apiKey = resolveSharedApiKey(validated.data.providerId, env);
    if (!apiKey) {
      return jsonWithHeaders(
        { error: "provider_unavailable", message: "Shared key not configured for provider." },
        503,
        corsHeaders,
      );
    }

    const contents = validated.data.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }],
      }));
    const systemText = validated.data.messages
      .filter((m) => m.role === "system")
      .map((m) => m.text)
      .join("\n\n");

    const upstreamRes = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(validated.data.modelId)}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          contents,
          ...(validated.data.maxOutputTokens
            ? { generationConfig: { maxOutputTokens: validated.data.maxOutputTokens } }
            : {}),
        }),
        signal: AbortSignal.timeout(30000),
      },
    );

    if (!upstreamRes.ok) {
      const errText = redactPotentialSecret(await upstreamRes.text().catch(() => ""), apiKey);
      return jsonWithHeaders(
        {
          error: "upstream_error",
          status: upstreamRes.status,
          message: errText.slice(0, 300),
        },
        upstreamRes.status >= 500 ? 502 : upstreamRes.status,
        corsHeaders,
      );
    }

    const streamHeaders = new Headers(corsHeaders);
    streamHeaders.set("Content-Type", "text/event-stream; charset=utf-8");
    return new Response(upstreamRes.body, { status: 200, headers: streamHeaders });
  }

  return jsonWithHeaders({ error: "not_found" }, 404, corsHeaders);
}

export default {
  fetch(request: Request, env: GatewayEnv): Promise<Response> {
    return handleGatewayRequest(request, env);
  },
};
