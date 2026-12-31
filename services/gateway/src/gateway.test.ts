import { describe, expect, it, vi } from "vitest";
import { handleGatewayRequest } from "./index.ts";
import { DailyRateLimiter, type GatewayEnv } from "./security.ts";

const enabledEnv: GatewayEnv = {
  SHARED_GATEWAY_ENABLED: "true",
  APP_ORIGIN: "https://owner.github.io",
  SESSION_SIGNING_SECRET: "test-signing-secret-must-stay-server-only",
  GEMINI_DEFAULT_API_KEY: "AIzaFakeServerOnlyKey12345",
  GLOBAL_DAILY_REQUEST_LIMIT: "3",
  PER_USER_DAILY_REQUEST_LIMIT: "2",
  MAX_REQUEST_BODY_BYTES: "4096",
};

describe("gateway security & routing", () => {
  it("reports healthy BYOK-only status on /health and blocks proxy when disabled", async () => {
    const res = await handleGatewayRequest(new Request("https://gateway.local/health"), {
      SHARED_GATEWAY_ENABLED: "false",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { sharedKeysEnabled: boolean; mode: string };
    expect(body.sharedKeysEnabled).toBe(false);
    expect(body.mode).toBe("byok-only-v0.1.0");

    const blocked = await handleGatewayRequest(
      new Request("https://gateway.local/v1/chat/stream", { method: "POST" }),
      { SHARED_GATEWAY_ENABLED: "false" },
    );
    expect(blocked.status).toBe(503);
  });

  it("enforces APP_ORIGIN CORS allowlist and rejects unallowlisted origins", async () => {
    const badOrigin = await handleGatewayRequest(
      new Request("https://gateway.local/v1/session", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      }),
      enabledEnv,
    );
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("issues signed session token, validates payload & size, enforces rate limits, and redacts keys", async () => {
    const limiter = new DailyRateLimiter();

    const sessionRes = await handleGatewayRequest(
      new Request("https://gateway.local/v1/session", {
        method: "POST",
        headers: { Origin: "https://owner.github.io" },
      }),
      enabledEnv,
      { limiter },
    );
    expect(sessionRes.status).toBe(200);
    const { token } = (await sessionRes.json()) as { token: string };

    // Tampered token rejected
    const badAuth = await handleGatewayRequest(
      new Request("https://gateway.local/v1/chat/stream", {
        method: "POST",
        headers: {
          Origin: "https://owner.github.io",
          Authorization: `Bearer ${token}tamper`,
        },
        body: "{}",
      }),
      enabledEnv,
      { limiter },
    );
    expect(badAuth.status).toBe(401);

    // Oversized body rejected
    const hugeRes = await handleGatewayRequest(
      new Request("https://gateway.local/v1/chat/stream", {
        method: "POST",
        headers: {
          Origin: "https://owner.github.io",
          Authorization: `Bearer ${token}`,
        },
        body: "x".repeat(5000),
      }),
      enabledEnv,
      { limiter },
    );
    expect(hugeRes.status).toBe(413);

    // Mock upstream returning an error containing the secret -> verify secret is redacted!
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`Upstream error for key ${enabledEnv.GEMINI_DEFAULT_API_KEY}`, {
          status: 400,
        }),
      )
      .mockResolvedValueOnce(new Response("data: {}\n\n", { status: 200 }));

    const r1 = await handleGatewayRequest(
      new Request("https://gateway.local/v1/chat/stream", {
        method: "POST",
        headers: {
          Origin: "https://owner.github.io",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          providerId: "google-gemini",
          modelId: "gemini-3.5-flash-lite",
          messages: [{ role: "user", text: "Hi" }],
        }),
      }),
      enabledEnv,
      { limiter, fetchImpl: fetchMock },
    );
    expect(r1.status).toBe(400);
    const r1Text = await r1.text();
    expect(r1Text).not.toContain(enabledEnv.GEMINI_DEFAULT_API_KEY);
    expect(r1Text).toContain("[REDACTED]");

    // Second allowed request succeeds
    const r2 = await handleGatewayRequest(
      new Request("https://gateway.local/v1/chat/stream", {
        method: "POST",
        headers: {
          Origin: "https://owner.github.io",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          providerId: "google-gemini",
          modelId: "gemini-3.5-flash-lite",
          messages: [{ role: "user", text: "Hi again" }],
        }),
      }),
      enabledEnv,
      { limiter, fetchImpl: fetchMock },
    );
    expect(r2.status).toBe(200);

    // Third request exceeds PER_USER_DAILY_REQUEST_LIMIT=2 -> 429
    const r3 = await handleGatewayRequest(
      new Request("https://gateway.local/v1/chat/stream", {
        method: "POST",
        headers: {
          Origin: "https://owner.github.io",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          providerId: "google-gemini",
          modelId: "gemini-3.5-flash-lite",
          messages: [{ role: "user", text: "Third" }],
        }),
      }),
      enabledEnv,
      { limiter, fetchImpl: fetchMock },
    );
    expect(r3.status).toBe(429);
  });
});
