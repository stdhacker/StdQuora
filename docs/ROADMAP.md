# STD QUORA — Phased Implementation Roadmap

**Product Name:** STD QUORA  
**Repository Root:** `C:\Users\ACER\Documents\GitHub\StdQuora`  
**Working Rule:** Execute one phase at a time, run verification checks, report changes/issues, and obtain owner approval before starting the next phase.

---

## Phase 0 — Discovery and Architecture _(Approved)_

- **Scope:** Inspect host environment, confirm toolchain compatibility, verify official provider API docs, confirm product name (**STD QUORA**), and write architecture/security/roadmap documentation.
- **Confirmed Decisions:**
  - Product name **STD QUORA** kept in one config file (`packages/shared/src/config/app.config.ts`).
  - First live adapter (Phase 3): **Google Gemini**.
  - `v0.1.0` launch scope: **BYOK-only** (no shared keys; Phase 8 deferred).
  - Web hosting base path: GitHub Pages at **`/StdQuora/`**.
  - Runtime LTS: **Node 24 LTS** verified compatible with Electron 40/41 (bundles Node 24) and Capacitor 7/8.
- **Deliverables:** `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/ROADMAP.md`.
- **Exit Criteria:** Coherent architecture with zero secrets or unverified provider assumptions.

## Phase 1 — Monorepo Foundation _(Current)_

- **Prerequisites:** Install `pnpm` globally (`npm install -g pnpm`), initialize Git repository in `C:\Users\ACER\Documents\GitHub\StdQuora`, and pin Node `24` LTS (`.nvmrc` + `engines`).
- **Scope:** Initialize `pnpm-workspace.yaml`, root `package.json`, `tsconfig.base.json`, ESLint/Prettier, Vitest, `.env.example`, `.gitignore`, centralized brand config in `packages/shared`, and placeholder shells for `apps/web`, `apps/desktop`, `apps/mobile`, `packages/*`, and `services/gateway` (skeleton only for BYOK-only v0.1.0). Add `.github/workflows/ci.yml`.
- **Exit Criteria:** Lint, typecheck, unit test baseline, and all three app shells (`web`, `desktop`, `mobile` web bundle) build cleanly from one repo.

## Phase 2 — Design System & Premium UI (Mock Data Only)

- **Scope:** Build `packages/ui` responsive shell (desktop collapsible sidebar, mobile bottom nav/drawer), dark-first + light theme, and all 7 primary views (`Chat`, `Models`, `Image Studio`, `Documents`, `Connections`, `Usage`, `Settings`) with skeleton states, empty states, and accessibility support.
- **Exit Criteria:** Polished responsive UI running against deterministic mock data; zero live API calls.

## Phase 3 — Provider Abstraction & First Adapter

- **Scope:** Implement `ProviderAdapter` contract, provider-neutral history conversion hooks, capability catalogue (`verifiedAt`), `CredentialVault` secure storage adapters, key masking, connection validation, and the **Google Gemini** adapter with streaming and mocked integration tests.
- **Exit Criteria:** Google Gemini streams responses end-to-end; API keys are masked in UI and stored via platform secure storage.

## Phase 4 — Multiple Connections & Connection Manager

- **Scope:** Support multiple named authorized connections per provider (test, enable, disable, rename, priority order, delete), per-connection health tracking, and provider-policy safeguards (e.g., warning when multiple keys share one project quota).
- **Exit Criteria:** Multiple connections managed cleanly without credential leakage.

## Phase 5 — Router, Modes & Failover

- **Scope:** Implement **Manual**, **Auto**, and **Smart** routing policies in `packages/core`, mid-chat provider/model switching, core **"Regenerate with another model"** workflow, capability & context-window mismatch warnings (never silently drop attachments or history), task classification, bounded retries with `Retry-After` handling, request cancellation (`AbortController`), transparent model/fallback badges under every assistant reply, and refusal preservation.
- **Exit Criteria:** Simulated `429`/`5xx`/auth errors trigger accurate classification, safe fallback, and transparent UI metadata; switching models warns on incompatible attachments or oversized context without silent truncation.

## Phase 6 — Usage & Remaining-Token Dashboard

- **Scope:** Implement `packages/quota` event persistence, provider-reported vs. estimated token tracking, rate-limit header capture, 7/30-day charts, connection health table, explicit `Unknown / Not provided by provider` states, and CSV/JSON export.
- **Exit Criteria:** Every metric shows its source and `Last updated` timestamp; no fabricated remaining-quota numbers.

## Phase 7 — Image & Document Workflows

- **Scope:** Wire **Image Studio** (separate image-generation vs. vision understanding workflows) and **Document Mode** (local TXT/MD/PDF/DOCX extraction, chunking progress, page/section citations, size validation, explicit upload consent).
- **Exit Criteria:** Capability guardrails block incompatible model selection; files never upload without user confirmation.

## Phase 8 — Secure Shared Default Gateway _(Deferred — v0.1.0 is BYOK-only)_

- **Scope:** Implement `services/gateway` on Cloudflare Workers only if/when shared project-owned keys are enabled in a later release. Add server-side secrets, session tokens, rate/daily limits, kill switch, CORS allowlist, UI labels distinguishing **Shared connection** vs. **Your personal API key**, and Privacy Notice / Terms.
- **Exit Criteria:** Zero shared keys in web/desktop/mobile artifacts; gateway rate-limit and CORS tests pass.

## Phase 9 — Cross-Platform Packaging & CI Releases _(Completed)_

- **Scope:** Finalized GitHub Pages deployment (`deploy-web.yml` at `/StdQuora/` with PWA manifest), Windows Electron installer/portable packaging config (`electron-builder.yml` + `release-desktop.yml`), Capacitor Android APK workflow (`release-android.yml` with JDK 21 & optional keystore signing secrets), and tag-triggered `release-all.yml`.
- **Exit Criteria:** Workflows and packaging configurations verified; secret scanning integrated into CI and release pipelines.

## Phase 10 — Release Hardening _(Completed)_

- **Scope:** Added Electron security hardening tests, React XSS-safety checks, automated `pnpm security:scan` across source and build outputs, dependency audit check, `docs/INSTALL.md`, `docs/USER_GUIDE.md`, and `docs/RELEASE_CHECKLIST.md`.
- **Exit Criteria:** Definition of Done (§20 of PRD) verified; known limitations documented honestly.

---

## Owner Decisions Requested Before Proceeding to Phase 1

1. **Workspace & `pnpm` setup:** Open `C:\Users\ACER\Documents\GitHub\StdQuora` as your active workspace in Antigravity, and confirm installing `pnpm` globally (`npm install -g pnpm`) plus initializing Git in that folder.
2. **First Provider for Phase 3:** Which provider should be implemented first? _(Suggested: **Google Gemini**, **OpenRouter**, or **Groq**)._
3. **Shared Default Keys (Phase 8):** Will **STD QUORA** launch as **BYOK-only** in v0.1.0, or with **shared default keys** via Cloudflare Workers?
4. **Public Web Origin:** Confirm planned GitHub Pages URL (e.g., `https://<github-username>.github.io/StdQuora/`) or custom domain for gateway CORS configuration.
