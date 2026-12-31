# STD QUORA — Release Hardening Checklist (`v0.1.0`)

## Definition of Done Verification

- [x] **Single repository** builds Web (`apps/web`), Windows Desktop (`apps/desktop`), Android Web/Capacitor shell (`apps/mobile`), and Gateway (`services/gateway`).
- [x] **No admin panel** or admin routes exist anywhere in the codebase.
- [x] **BYOK-only v0.1.0:** Shared server keys are disabled (`SHARED_GATEWAY_ENABLED="false"`).
- [x] **Multiple authorized connections:** Supported per provider with rename, priority ordering, health tracking, per-connection usage stats, and project/account policy warnings.
- [x] **AI Modes & Core Switching:** Manual, Auto, and Smart modes work; mid-chat switching, model badge under every assistant reply, `"Regenerate with another model"`, and non-silent compatibility warnings are implemented.
- [x] **Image & Document workflows:** Separate image generation vs. vision inspection; local extraction, chunking, and explicit consent gate before external upload.
- [x] **Streaming & Cancellation:** Live SSE streaming (`GeminiAdapter`) + `AbortController` stop support.
- [x] **Honest Usage Dashboard:** Distinguishes provider-reported usage from local estimates and shows `"Unknown / Not provided by provider"` when unavailable.
- [x] **Security Hardening:** Electron `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP headers, React-only XSS-safe message rendering, Gateway CORS/session/rate-limit/redaction tests, and automated `pnpm security:scan`.
- [x] **Documentation:** `ARCHITECTURE.md`, `SECURITY.md`, `ROADMAP.md`, `INSTALL.md`, `USER_GUIDE.md`, and `RELEASE_CHECKLIST.md` present.

## Known Limitations (`v0.1.0`)

1. **Live Provider Coverage:** **Google Gemini** is the live verified adapter in `v0.1.0`. Groq and OpenRouter entries remain unverified/mock placeholders until future adapter releases.
2. **Release Signing Secrets:** Windows Authenticode (`WIN_CSC_LINK`) and Android release keystore (`ANDROID_KEYSTORE_BASE64`) secrets are wired in GitHub Actions workflows and require provisioning by the project owner for signed public binaries.
3. **Interactive GUI / Real-Device QA:** Unit, mocked integration, TypeScript, lint, secret scan, and production bundle builds are verified; interactive GUI launch on Windows EXE and physical Android APK smoke testing should be performed on the generated CI artifacts before announcing public release.
4. **PDF / DOCX Local Extraction:** Dependency-free extraction handles plain text, Markdown, CSV, JSON, and uncompressed literal PDF/XML streams; scanned/image-only or heavily compressed PDFs display a clear notice recommending plain-text/Markdown export.
5. **Gateway Rate Limiter Persistence:** `services/gateway` uses an in-memory per-isolate limiter; if shared keys are ever enabled in a future release, attach Cloudflare KV / Durable Objects for cross-edge state.
