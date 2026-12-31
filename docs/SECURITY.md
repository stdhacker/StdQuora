# STD QUORA — Security, Privacy & Compliance Specification

**Status:** Phase 0 Baseline  
**Scope:** Web (`apps/web`), Windows Desktop (`apps/desktop`), Android (`apps/mobile`), Shared Gateway (`services/gateway`), CI/CD (`.github/workflows`).

---

## 1. Non-Negotiable Security Rules

1. **No Admin Panel:** There are no admin accounts, admin dashboards, admin API routes, or runtime secret editors. Shared gateway configuration and kill switches are managed solely via encrypted hosting/CI secrets and environment variables.
2. **Zero Secrets in Client Artifacts:** Never place provider API keys or signing secrets in:
   - Git repository files
   - Vite `VITE_*` environment variables
   - Web JavaScript bundles or GitHub Pages artifacts
   - Electron renderer code
   - Android APK resources
   - Logs, crash reports, or analytics events
3. **Never Display Stored Keys:** After saving a BYOK key, the UI displays only a masked suffix (e.g., `••••abcd`). Editing requires replacing or revoking the credential.
4. **No Evasion or Abuse Automation:** STD QUORA must never automate account creation, identity cycling, or credential rotation designed to bypass free-tier limits, rate limits, verification checks, or provider terms of service.

---

## 2. Platform-Specific Credential Storage

Credentials are accessed strictly through `packages/storage`'s `CredentialVault` interface:

| Platform                                | Storage Mechanism                                                                                | Security Guarantees & Limitations                                                                                                                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Windows Desktop (Electron)**          | Electron `safeStorage` API (backed by Windows **DPAPI**) + encrypted local store in main process | `contextIsolation: true`, `nodeIntegration: false`, strict IPC allowlist in `preload`. Renderer never reads raw API keys directly when requests are executed from main process or scoped securely.                                                          |
| **Android (Capacitor)**                 | Native secure storage plugin backed by **Android Keystore** (`AES-256-GCM`)                      | Keys remain encrypted at rest using hardware/OS keystore primitives. Never stored in `localStorage` or unencrypted `SharedPreferences`.                                                                                                                     |
| **Web (Browser-only BYOK)**             | Browser IndexedDB (optionally Web Crypto wrapped)                                                | **Explicit user disclosure required:** browser storage is vulnerable to XSS or malicious browser extensions and does not provide hardware-backed secret isolation. Users are advised to use scoped/capped keys or Desktop/Mobile builds for sensitive keys. |
| **Shared Gateway (`services/gateway`)** | Cloudflare Workers encrypted Secrets                                                             | Keys stay exclusively server-side and are never returned in any response payload or error trace.                                                                                                                                                            |

---

## 3. Shared Default Gateway Security (`services/gateway`)

If the project owner enables shared default credentials on Cloudflare Workers:

- **Secret Management:** Stored as encrypted Worker secrets (`GEMINI_DEFAULT_API_KEY`, etc.), supporting multiple named server-side connections without exposing labels/secrets to clients.
- **Session & Origin Controls:**
  - Strict CORS allowlist (`APP_ORIGIN`)—never wildcard `*` with credentialed requests.
  - Short-lived signed anonymous/session tokens (`SESSION_SIGNING_SECRET`) to enforce per-user fairness without requiring full user accounts in v1.
- **Abuse & Spend Protection:**
  - Per-user, per-IP, and global daily request caps (`PER_USER_DAILY_REQUEST_LIMIT`, `GLOBAL_DAILY_REQUEST_LIMIT`).
  - Concurrent stream limits and strict `MAX_REQUEST_BODY_BYTES` validation via Zod.
  - Upstream request timeouts to prevent hung isolates.
  - Environment-level **kill switch** (`SHARED_GATEWAY_ENABLED=false`) to halt shared traffic immediately if abused.
  - Optional CAPTCHA/bot verification hook if public abuse occurs.
- **Privacy in Gateway Logs:** Log only operational metadata (timestamp, provider, model, token counts, latency, error class). **Never** log prompts, file contents, `Authorization` headers, or API keys.

---

## 4. Client & Content Security

- **XSS Prevention:** All model-generated Markdown and code blocks must pass through a strict sanitizer (e.g., DOMPurify / `rehype-sanitize`). Arbitrary HTML execution from model output is disabled.
- **Content Security Policy (CSP):**
  - Enforced via `<meta>` / response headers on Web and Electron `session.defaultSession.webRequest.onHeadersReceived`.
  - Electron blocks arbitrary remote navigation (`will-navigate`) and external window opening (`setWindowOpenHandler`) to allowlisted URLs only.
- **Attachment & Document Safety:**
  - Validate file extensions, MIME types, and byte/page limits before reading.
  - Extract text locally (TXT, Markdown, PDF, DOCX where feasible) before sending to providers.
  - Display a clear pre-upload confirmation/notice showing **which provider** and **which connection type** (Personal BYOK vs. Shared Gateway) will receive the document or image.

---

## 5. Error Handling, Retries & Safety Refusals

- **401 / 403 Invalid Key:** Mark connection `Needs attention`; stop immediately without retry loops.
- **429 Rate Limit / Quota Exhausted:** Respect `retry-after` headers; only fail over to another eligible connection if user policy and provider terms permit.
- **5xx / Network Timeout:** Bounded exponential backoff with jitter. Avoid duplicate retries on non-idempotent billable actions (e.g., image generation) unless idempotency is supported.
- **Content / Policy Refusal:** Surface the provider's refusal transparently. Never automatically route around safety refusals.

---

## 6. CI/CD & Release Security Checklist

- Automated secret scanning on repository source and build outputs (`apps/web/dist`, Electron `dist`, Android APK assets) in GitHub Actions.
- Dependency audit check in CI.
- Android release signing keystore and Windows code-signing certificate stored strictly as GitHub Actions Secrets—never committed to the repo. (If Windows signing is not configured initially, document SmartScreen warnings in release notes.)
- Publish Privacy Notice and Terms before public shared-gateway launch.
