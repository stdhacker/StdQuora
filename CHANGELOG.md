# Changelog

All notable changes to **STD QUORA** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [3.1.0] - 2027-01-01

Commit: `680b5a7` · Tag: `v3.1.0`

### Phase 1 — Design System & Core UI Refinement

#### UI Improvements

- Added shared CSS design tokens (`--sq-bg`, `--sq-surface`, `--sq-surface-muted`, `--sq-border`, `--sq-focus`) and accessible `:focus-visible` outlines in `apps/desktop/src/renderer/src/index.css`.
- Built `packages/ui/src/components/ModelPickerPopover.tsx`: searchable, provider-grouped model selector displaying connection readiness (`READY` / unconfigured indicator) and capability tags (`Image`, `Vision`, `Docs`, `Reason`).
- Added collapsible desktop sidebar (`Ctrl+B` and titlebar toggle) with drag-resizing and minimum desktop window width `780` in `packages/ui/src/AppShell.tsx` and `apps/desktop/src/main/index.ts`.
- Consolidated header actions in `packages/ui/src/views/ConnectionsView.tsx` into a single row (`Refresh Health`, `Import / Backup` dropdown, `+ Add connection`).
- Flattened nested border containers and removed the non-functional `Language` dropdown in `packages/ui/src/views/SettingsView.tsx`.

#### Added / Modified

- `apps/desktop/src/renderer/src/index.css`
- `apps/desktop/src/main/index.ts`
- `packages/ui/src/AppShell.tsx`
- `packages/ui/src/components/ModelPickerPopover.tsx` (new)
- `packages/ui/src/views/ChatView.tsx`
- `packages/ui/src/views/ConnectionsView.tsx`
- `packages/ui/src/views/SettingsView.tsx`
- `packages/ui/src/state/useWorkspaceStore.ts` (`switchModelMidChat(id, pinManual)`)

---

### Phase 2 — Chat Engine, Attachments & Image UX

#### Added / Improved

- Extended `NeutralMessagePartSchema` in `packages/shared/src/types/domain.ts` with optional `fileName`, `sizeBytes`, `generated`, and `extractionWarning` metadata.
- Expanded `ALLOWED_DOCUMENT_EXTENSIONS` in `packages/core/src/documents.ts` (including `.ts`, `.tsx`, `.py`, `.go`, `.rs`, `.sql`, `.yaml`, etc.), added `formatBytes()`, `isImageFileCandidate()`, `validateImageFile()` (15 MB limit), and null-byte binary corruption checks.
- Added drag-and-drop attachment overlay, per-conversation unsent draft persistence (`stdquora.drafts.v1`), near-bottom smart auto-scroll (`isNearBottomRef`), pre-send non-vision and image-generation capability warning banners with a one-click `Switch to Smart` action, and `generated: true` image indicators in `packages/ui/src/views/ChatView.tsx` and `packages/ui/src/state/useWorkspaceStore.ts`.

#### Tests

- Updated `packages/core/src/documents.test.ts` covering expanded extensions, image validation, and null-byte rejection.

---

### Phase 3 — Provider Manager, Smart Routing & About Cleanup

#### Added / Improved

- Added `isConnectionInCooldown()` (45 s for `rate-limited`, 20 s for `temporarily-unavailable`) in `packages/core/src/index.ts` and integrated it into `selectEligibleConnections()`.
- Added `msg.routingReason` tooltips, amber `msg.fallbackReason` badges, and Arena context policy notes in `packages/ui/src/views/ChatView.tsx`.
- Added **Suggested fix** diagnostic hints inside the connection detail modal in `packages/ui/src/views/ConnectionsView.tsx`.

#### Changed / Removed

- Removed `packages/ui/src/components/AboutDeveloperModal.tsx`, the `About Nitesh` button in `packages/ui/src/views/SettingsView.tsx`, and the `Nitesh` footer button in `packages/ui/src/AppShell.tsx`, while retaining the four social links (GitHub, LinkedIn, Telegram, Instagram) in the sidebar footer.

#### Security Fixes

- Tightened Electron `Content-Security-Policy` `connect-src` to `'self' https://* http://localhost:* http://127.0.0.1:*;` in `apps/desktop/src/main/index.ts`.

#### Tests

- Added cooldown prioritization assertions in `packages/core/src/router.test.ts`.

---

### Phase 4 — Usage, Quota Intelligence & Model Performance Lab

#### Added / Improved

- Extended `desktop:get-diagnostics` in `apps/desktop/src/main/index.ts` and `packages/ui/src/views/SettingsView.tsx` to report `arch`, `APP_CONFIG.version`, `sqliteDbSizeBytes`, `sqliteSchemaVersion`, `sqliteIntegrityStatus`, and `sqliteBackupCount`.
- Added **Model Performance Lab** (`BenchmarkRunResult`, `BenchmarkSession`, `runModelBenchmark`, `clearBenchmarkHistory`) with an **Overview & Analytics | Performance Lab** tab switch in `packages/ui/src/views/UsageView.tsx` and `packages/ui/src/state/useWorkspaceStore.ts`, explicitly marking unavailable provider quotas as `"Quota information unavailable"` rather than fabricating numbers.

---

### Phase 5 — SQLite Persistence, Personas & Project Knowledge Base

#### Database Changes

- Added SQLite schema migration `v2` in `apps/desktop/src/main/SqliteMemoryDatabase.ts`: added `persona_id` column on `conversations` and `idx_convs_updated` index, mapped `personaId` in `readChatsPayload()`, and replaced full-table `DELETE` wipes in `writeChatsPayload()` and `writeConnections()` with incremental upserts (`ON CONFLICT(id) DO UPDATE`) plus stale-row cleanup.

#### Added / Improved

- Added `indexProjectFile()` (with credential/secret refusal and FNV-1a content hashing) and `removeProjectFileReference()` in `packages/ui/src/state/useWorkspaceStore.ts`, wired into the **Files** tab of `packages/ui/src/components/ProjectWorkspaceModal.tsx`.
- Added `updateCustomPersona()` (**Edit**) and `duplicatePersona()` (**Duplicate**) controls under **Settings → Chat → System Personas** in `packages/ui/src/views/SettingsView.tsx`.

#### Tests

- Updated `apps/desktop/src/desktop-security.test.ts` to assert schema version `2` and `personaId` persistence across SQLite restarts.

---

### Phase 6 — Productivity Suite & Multi-Model Arena Upgrades

#### Added

- **Prompt Library** (`PromptTemplateSchema` in `packages/shared/src/types/domain.ts`, `packages/ui/src/components/PromptLibraryModal.tsx`): search, tag filtering, template CRUD (`stdquora.prompts.v1`), `{{variable}}` placeholder substitution, and **Insert into composer** without auto-sending.
- **Workflow Runner, Research Mode & Code Diff Preview** (`packages/ui/src/components/WorkflowModal.tsx`):
  - **Workflow Runner**: ordered linear prompt steps with `{{prev}}` chaining, cancellation, per-step retry/model override, and **Save final output** to the active project.
  - **Research Mode**: 3-stage offline technical brief generator with an explicit `"Offline / Model knowledge only"` notice when live web access is unavailable.
  - **Code Diff Preview**: read-only line-by-line LCS diff preview (`+N / -M`) and **Copy patch** (`"Preview only — never modifies files on disk"`).
- **AI Council Synthesis & Bounded AI Debate**: added `runCouncilSynthesis` / `acceptCouncilSynthesis` inside the Arena comparison panel, plus a **Compare | Debate** toggle with bounded 2–3 round debates (`runAiDebate`, `stopAiDebate`, `acceptDebateSummary`) in `packages/ui/src/views/ChatView.tsx`, `packages/ui/src/state/useWorkspaceStore.ts`, and `packages/ui/src/components/CommandPaletteModal.tsx`.

---

### Phase 7 — Windows Portable Mode, Performance, Security & Release (`3.1.0`)

#### Added / Improved

- Bumped application version to **`3.1.0`** in `packages/shared/src/config/app.config.ts`, `package.json`, `apps/desktop/package.json`, `apps/mobile/package.json`, and `apps/web/package.json`.
- Configured GitHub `publish` metadata in `apps/desktop/electron-builder.yml` (with `--publish never` in `package:win`) so Windows packaging emits `latest.yml` and `.blockmap` files alongside `STD QUORA-3.1.0-portable.exe` and `STD QUORA-Setup-3.1.0.exe`.
- Added `resolveUserDataStrategy()` in `apps/desktop/src/main/index.ts`: detects `PORTABLE_EXECUTABLE_DIR`, probes writability, and stores SQLite DB, backups, attachments, logs, and encrypted vault in `<exeDir>\STD QUORA Data` (`portable-local`), falling back safely to `%APPDATA%\STD QUORA` (`portable-appdata-fallback`) if the portable folder is read-only.
- Added 1 MB log rotation (`MAX_APP_LOG_BYTES`, `app.log` → `app.log.1`) inside `appendAppLog()`.
- Added optional **Launch STD QUORA on Windows startup** IPC (`desktop:get-login-item`, `desktop:set-login-item`) in `apps/desktop/src/main/index.ts`, `apps/desktop/src/preload/index.ts`, `packages/storage/src/desktop/ElectronWorkspaceStore.ts`, `packages/ui/src/state/useWorkspaceStore.ts`, and `packages/ui/src/views/SettingsView.tsx`.
- Added `globalShortcutRegistered` status reporting (`Alt+Space`) and storage mode display in **Settings → App & Updates → Diagnostics**.

#### Bug Fixes & Security Updates

- Fixed update UI check in `packages/ui/src/views/SettingsView.tsx` to match `desktop:check-updates` status `"available"` in addition to `"update-available"`.
- Added `setWindowOpenHandler` and `will-navigate` guards to the `Alt+Space` floating mini-window (`quickWin`) in `apps/desktop/src/main/index.ts`.
- Added `PORTABLE_EXECUTABLE_DIR` and `MAX_APP_LOG_BYTES` assertions to `apps/desktop/src/desktop-security.test.ts`.

---

### Post-Phase 7 — Desktop & Android UI Polish, Settings Audit & Release Sync

#### UI Improvements

- **Sidebar & Mobile Drawer Footer** (`packages/ui/src/AppShell.tsx`): removed the profile display name from the sidebar footer, arranged **API Keys** (with count badge), **Usage**, and **Settings** in one single horizontal icon row (`grid-cols-3`), and placed **GitHub, LinkedIn, Telegram, Instagram** icons plus the **Theme toggle** on one bottom horizontal line.
- **Custom Header Popovers & Mode-Aware Composer** (`packages/ui/src/views/ChatView.tsx`, `packages/ui/src/components/ModelPickerPopover.tsx`): replaced native OS `<select>` elements for Persona and Project with styled custom popovers, restricted `<ModelPickerPopover />` visibility strictly to **`Manual`** mode (hidden in **`Smart`** and **`Low`**), placed mobile `Send` / `Stop` beside the message `<textarea>`, added a compact mobile mode dropdown (`Smart ▾` / `Low ▾` / `Manual ▾`), and made **Compare** icon-only on narrow mobile screens.
- **Accent Tokens & Mobile Styling** (`apps/desktop/src/renderer/src/index.css`, `apps/mobile/src/index.css`, `packages/ui/src/views/SettingsView.tsx`): added `[data-accent="cyan|blue|violet"]` CSS variables, `.no-scrollbar` utility, `touch-action: manipulation`, and safe-area header/drawer insets.

#### Bug Fixes

- Fixed `packages/ui/src/components/BrandIcon.tsx` using React `useId()` for SVG gradient IDs (`stdq-bg-*`, `stdq-rim-*`, `stdq-q-*`, `stdq-core-*`) so hidden `md:flex` desktop elements no longer break SVG gradient rendering on Android/mobile viewports.
- Fixed mobile header `z-index` stacking (`relative z-30` on `<header>`), anchored mobile Persona/Project/Compare popovers inside viewport bounds (`fixed inset-x-3 ... sm:absolute`), and constrained Arena comparison cards and `CodeBlock` wrappers (`min-w-0 max-w-full overflow-hidden`, `grid-cols-1`) in `packages/ui/src/views/ChatView.tsx` and `packages/ui/src/components/CodeBlock.tsx` to prevent overlap and right-edge clipping on mobile.
- Wired `settings.streamResponses`, `settings.autoRefreshUsage`, `settings.lowQuotaWarningPct` (against `localLimits`), and `pendingProjectId` (pre-first-message project assignment) in `packages/ui/src/state/useWorkspaceStore.ts`.
- Fixed `onConnectionHealthChange` notification labels to look up the exact failing connection (`connId`) via `connectionsRef.current`.
- Updated `README.md` badges, artifact names, shortcuts, and feature highlights for `v3.1.0`.

---

### Verification (`v3.1.0`)

- **Automated Checks** (run with `.stdq-repo-vault.enc` unlocked): `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm -r test` (**55 / 55 tests passed** across 12 test files: `@std-quora/shared` 3, `@std-quora/providers` 13, `@std-quora/quota` 2, `@std-quora/storage` 5, `gateway` 3, `@std-quora/core` 22, `@std-quora/ui` 4, `@std-quora/desktop` 3), `pnpm --filter @std-quora/desktop package:win`, `pnpm build:mobile`, and `pnpm security:scan` (`SECRET_SCAN: CLEAN`).
- **Post-Lock Checks** (`.stdq-repo-vault.enc` locked `2/2`): `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, and `pnpm security:scan` exited `0`.
- **Electron GUI & Dual-Viewport Verification**:
  - Verified Phase 1–7 interactive flows and `390×844` Android mobile bundle (`apps/mobile/dist/index.html`) + `1280×840` Desktop UI with zero console errors and zero horizontal overflow.
  - Verified packaged `STD QUORA-3.1.0-portable.exe` Launch 1 → Close → Launch 2 persistence creating `STD QUORA Data\database\stdquora.sqlite`, `STD QUORA Data\backups`, and `STD QUORA Data\logs\app.log`.

### Known Limitations (`v3.1.0`)

- **Windows Code Signing**: Local builds skip Authenticode signing when `WIN_CSC_LINK` is not configured.
- **Offline Research Mode**: Research Mode uses configured LLM knowledge only; live web search and URL fetching are not included.
- **Live Provider Requests in Automated Tests**: Automated Vitest and Electron harness suites test adapter/router logic and UI state locally without requiring live provider API keys at test time.
- **Protected Vault Tests**: `pnpm -r test` requires unlocking `.stdq-repo-vault.enc` (`STDQ_REPO_KEY`) because locked repository stubs intentionally return `LOCKED_MSG`.

---

## [3.0.0] - 2026-12-31

Commits: `1bfbcf3`, `7e5d668`, `eb081b8` · Tag: `v3.0.0`

### Summary

- Initial monorepo release on GitHub (`stdhacker/StdQuora`) unifying **Windows Desktop** (`apps/desktop` Electron), **Android** (`apps/mobile` Capacitor), **Web** (`apps/web`), and optional **Gateway** skeleton (`services/gateway`) across `@std-quora/shared`, `@std-quora/providers`, `@std-quora/quota`, `@std-quora/storage`, `@std-quora/core`, and `@std-quora/ui`.
- Implemented BYOK multi-provider adapters (Google Gemini native REST/SSE + image generation, Anthropic, OpenAI-compatible presets for Groq, OpenRouter, Mistral, Cerebras, Together, DeepSeek, NVIDIA NIM, Hugging Face, and custom endpoints).
- Implemented OS-backed `safeStorage` (Windows DPAPI) and Android Keystore credential vaults, `.json`/`.env`/`.txt` key import with deduplication, password-encrypted (`AES-256-GCM` + `PBKDF2-SHA256`) export/restore, local-first SQLite memory/conversation storage (`SqliteMemoryDatabase`), custom system personas, Arena side-by-side comparison, `Alt+Space` floating Quick Ask window, `Ctrl+Shift+P` Command Palette, multi-format chat export (`.md`, `.txt`, `.pdf`, `.json`, `.html`), `.stdq-repo-vault.enc` source protection, and GitHub Actions CI/Release workflows (`ci.yml`, `release-desktop.yml`, `release-android.yml`, `release-all.yml`).
