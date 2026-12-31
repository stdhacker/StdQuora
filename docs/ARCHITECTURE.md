# STD QUORA — Architecture Specification

**Product Name:** STD QUORA (centralized in `packages/shared/src/config/app.config.ts`)  
**Repository Root:** `C:\Users\ACER\Documents\GitHub\StdQuora`  
**Status:** Phase 1 — Monorepo Foundation (Phase 0 approved)  
**Repository Strategy:** Single TypeScript pnpm monorepo deploying Web (GitHub Pages at `/StdQuora/`), Windows Desktop (Electron EXE), Android Mobile (Capacitor APK), and a Phase 1 skeleton for `services/gateway` (v0.1.0 launches BYOK-only; shared keys deferred).

---

## 1. Environment & Toolchain Discovery

Verified on local Windows host during Phase 0:

| Tool / Runtime          | Local Status             | Target / CI Plan                                                                                                                   |
| ----------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| **OS**                  | Windows                  | Windows (dev & Desktop CI), Ubuntu (Web/Android/Gateway CI)                                                                        |
| **Node.js**             | `v26.13.0`               | Pin `.nvmrc` / `engines` to **Node `24.x` LTS** (verified: Electron 40/41 bundle Node 24.x, and Capacitor 7/8 support Node 24 LTS) |
| **npm**                 | `12.2.0`                 | Used only to bootstrap `pnpm` if absent                                                                                            |
| **pnpm**                | Not installed on PATH    | Install globally (`npm install -g pnpm`) before Phase 1; pin `packageManager` in root `package.json`                               |
| **Git**                 | `2.53.0.windows.2`       | Target folder `StdQuora` is not yet initialized as a git repo (`git init` + remote setup in Phase 1)                               |
| **Java (JDK)**          | Oracle Java path present | Pin **JDK 21** in Android CI (required by Capacitor 7/8 & Android Gradle Plugin)                                                   |
| **Android SDK / `adb`** | Not installed on PATH    | Android APK builds run via GitHub Actions; local Android Studio/SDK optional for device testing                                    |

---

## 2. High-Level System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Applications (STD QUORA)"]
        WEB["apps/web\nReact + Vite (GitHub Pages)"]
        DESK["apps/desktop\nElectron Shell (Windows EXE)"]
        MOB["apps/mobile\nCapacitor Shell (Android APK)"]
    end

    subgraph Shared["Shared TypeScript Packages"]
        UI["packages/ui\nDesign System & Views"]
        CORE["packages/core\nRouter (Manual/Auto/Smart), Failover, Retries"]
        QUOTA["packages/quota\nToken Accounting & Honest Quota Tracker"]
        PROV["packages/providers\nNormalized ProviderAdapter & Capability Matrix"]
        STOR["packages/storage\nPlatform Vault & History Interfaces"]
        SH["packages/shared\nBrand Config, Zod Schemas, Types, Masking"]
    end

    subgraph PlatformStorage["Platform Secure Storage & Persistence"]
        IDB["Browser IndexedDB\n(Web Chats + Disclosed BYOK Limitations)"]
        DPAPI["Electron safeStorage (DPAPI)\n+ Local SQLite / File Store"]
        KEYSTORE["Android Keystore (AES-256-GCM)\n+ Native Local DB"]
    end

    subgraph Backend["Optional Public Shared Gateway"]
        GW["services/gateway\nCloudflare Workers (Encrypted Secrets,\nRate Limits, Session Auth, Kill Switch)"]
    end

    subgraph Providers["Upstream AI Providers"]
        GEM["Google Gemini API"]
        GROQ["Groq API"]
        OR["OpenRouter API"]
        OAI["OpenAI API"]
        ANT["Anthropic API"]
        LOC["Local Ollama (Optional)"]
    end

    WEB --> UI
    DESK --> UI
    MOB --> UI

    UI --> CORE
    CORE --> PROV
    CORE --> QUOTA
    CORE --> STOR
    UI --> SH
    CORE --> SH

    WEB --> IDB
    DESK --> DPAPI
    MOB --> KEYSTORE

    PROV -->|"Direct BYOK (where CORS & platform allow)"| Providers
    PROV -->|"Gateway / CORS-restricted / Shared Keys"| GW
    GW --> Providers
```

### Architectural Principles

1. **No Admin Panel:** Zero admin routes, admin roles, or secret-management UI. Any shared keys live exclusively in Cloudflare Workers / GitHub Actions encrypted secrets.
2. **Strict Separation of Secrets vs. Data:** Credentials are stored behind `packages/storage`'s `CredentialVault` interface (`safeStorage` on Electron, Android Keystore on Capacitor, disclosed browser storage or server vault on Web). Conversations and usage events reference only a `secureCredentialReference` ID—never raw API keys.
3. **Honest Quota Reporting:** Provider-reported quotas, rate-limit headers, locally observed token counts, and user-entered estimated limits are stored and displayed as separate fields with `tokenSource` and `lastUpdated` timestamps. Unknown limits always render as **Unknown / Not provided by provider**.
4. **Transparent Routing & Failover:** Manual, Auto, and Smart modes live in `packages/core`. Every assistant message records the actual `providerId`, `modelId`, `connectionLabel`, latency, and any `fallbackReason`, and displays the model used under every assistant reply. Content-policy refusals are never routed around.
5. **Mid-Chat Model Switching & Provider-Neutral History:** Users can switch provider/model at any message inside the same conversation, and **"Regenerate with another model"** is a core chat feature. Chat history is stored in a provider-neutral message schema in `packages/shared` / `packages/storage` and converted per request by each `ProviderAdapter`. If switching to a model that lacks image/file support or has a smaller context window than the current conversation, the app must warn the user explicitly and **never silently drop content**.

---

## 3. Monorepo Structure & Package Responsibilities

```text
StdQuora/
├── apps/
│   ├── web/                 # React + Vite SPA (GitHub Pages deployable)
│   ├── desktop/             # Electron main + strict preload + renderer wrapper
│   └── mobile/              # Capacitor Android shell + native bridges
├── packages/
│   ├── shared/              # Product config ("STD QUORA"), Zod schemas, types, masking
│   ├── storage/             # CredentialVault + History/Usage store abstractions & adapters
│   ├── providers/           # ProviderAdapter contract, capability matrix, adapters, mocks
│   ├── quota/               # Usage aggregation, header parsing, honest estimate engine
│   ├── core/                # Chat controller, Manual/Auto/Smart router, retry/failover
│   └── ui/                  # Shared Tailwind design system & multi-view workspace UI
├── services/
│   └── gateway/             # Cloudflare Workers proxy for shared keys & CORS-blocked APIs
├── docs/
│   ├── ARCHITECTURE.md
│   ├── SECURITY.md
│   └── ROADMAP.md
├── .github/workflows/       # ci.yml, deploy-web.yml, release-desktop.yml, release-android.yml
├── .env.example
├── package.json
└── pnpm-workspace.yaml
```

---

## 4. Dependency & Version Compatibility Plan

Target baseline verified against current ecosystem compatibility:

| Layer                 | Planned Technology                              | Compatibility Notes                                                                                    |
| --------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Language**          | TypeScript (`strict: true`)                     | Shared `tsconfig.base.json` across all packages                                                        |
| **Package Manager**   | `pnpm` workspaces                               | Fast deterministic installs; avoid unnecessary build orchestration overhead                            |
| **Frontend Core**     | React 19 + Vite (7.x or 8.x)                    | Verify `electron-vite` + `@vitejs/plugin-react` alignment in Phase 1 before locking Vite major version |
| **Styling & Icons**   | Tailwind CSS + Lucide Icons                     | Accessible primitives, dark-first theme + light theme, `prefers-reduced-motion`                        |
| **State & Queries**   | Zustand + TanStack Query                        | Small predictable client state + async cache/invalidation                                              |
| **Validation**        | Zod                                             | Runtime validation at provider, storage, and gateway boundaries                                        |
| **Desktop Shell**     | Electron + `electron-vite` + `electron-builder` | `contextIsolation: true`, `nodeIntegration: false`, Windows DPAPI via `safeStorage`                    |
| **Mobile Shell**      | Capacitor 7/8 (Android)                         | JDK 21, target SDK 35/36, native Keystore secure-storage plugin                                        |
| **Gateway Runtime**   | Cloudflare Workers + Wrangler v4                | 128 MB isolate RAM, TypeScript (`@cloudflare/workers-types`), `nodejs_compat`                          |
| **Testing & Quality** | Vitest + ESLint + Prettier                      | Unit/integration tests with mocked provider responses; zero live quota spend in CI                     |

---

## 5. Provider Integration & Official API Constraints

Verified against official provider documentation during Phase 0:

| Provider                      | Official Docs                           | Base Endpoint                                                        | Capabilities                                                                                                   | Rate Limits & Quota Visibility                                                                                                                                                                                                                                          | Browser CORS & Routing Implications                                                                                                                                                        |
| ----------------------------- | --------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Google Gemini**             | `https://ai.google.dev/gemini-api/docs` | `https://generativelanguage.googleapis.com/v1beta` (`@google/genai`) | Text, reasoning, coding, vision, PDF/docs, image generation (`@google/genai` image models), streaming          | **RPM, TPM, RPD** (resets midnight PT). Limits apply **per Google Cloud / AI Studio project**, not per key. `429 RESOURCE_EXHAUSTED`. No simple REST balance endpoint for free-tier remaining tokens -> report observed usage + `Unknown` unless user sets an estimate. | Direct browser calls risk CORS quirks (especially OpenAI-compat layer) & key exposure. Desktop/Mobile can call natively; Web should route via gateway or clearly disclose CORS/key limits. |
| **Groq**                      | `https://console.groq.com/docs`         | `https://api.groq.com/openai/v1`                                     | Fast text, reasoning, coding, tool use, audio (`whisper-large-v3`), select vision models (no image generation) | **RPM, RPD, TPM, TPD** by tier. Returns rich headers: `retry-after`, `x-ratelimit-limit-requests`, `x-ratelimit-limit-tokens`, `x-ratelimit-remaining-requests`, `x-ratelimit-remaining-tokens`, `x-ratelimit-reset-*`.                                                 | Server/gateway proxy recommended for Web to protect API keys and avoid CORS failures.                                                                                                      |
| **OpenRouter**                | `https://openrouter.ai/docs`            | `https://openrouter.ai/api/v1`                                       | Multi-model text, reasoning, coding, vision, structured output; live catalogue via `GET /api/v1/models`        | `GET /api/v1/key` returns per-key spend & `limit_remaining`; `GET /api/v1/credits` requires management/owner key. `:free` models capped at **20 RPM** and **50 or 1,000 RPD** account-wide (multiple keys do not multiply free quota). Errors: `402`, `403`, `429`.     | Supports CORS natively, though exposing uncapped keys in browser JS is discouraged.                                                                                                        |
| **OpenAI**                    | `https://platform.openai.com/docs`      | `https://api.openai.com/v1`                                          | Text, reasoning, coding, vision, image generation, embeddings, audio                                           | **RPM, TPM**, org spend caps. Headers: `x-ratelimit-limit-*`, `x-ratelimit-remaining-*`, `x-ratelimit-reset-*`, `x-should-retry`.                                                                                                                                       | **Direct browser CORS is blocked** by `api.openai.com`. Web requests **must** pass through `services/gateway` (or desktop/mobile native HTTP).                                             |
| **Anthropic**                 | `https://docs.anthropic.com`            | `https://api.anthropic.com/v1`                                       | Text, reasoning, coding, vision, PDF/documents, tool use (no image generation)                                 | **RPM, ITPM, OTPM** continuous token bucket + `retry-after` on `429`.                                                                                                                                                                                                   | CORS requires opt-in header `anthropic-dangerous-direct-browser-access: true` and org-level permission. Prefer gateway proxy on Web.                                                       |
| **Mistral AI** _(optional)_   | `https://docs.mistral.ai`               | `https://api.mistral.ai/v1`                                          | Text, coding, vision, embeddings                                                                               | **TPM, RPS** tiered by 30-day spend; `x-ratelimit-remaining-*` headers.                                                                                                                                                                                                 | Proxy recommended for Web.                                                                                                                                                                 |
| **Ollama** _(optional local)_ | `https://ollama.com`                    | `http://localhost:11434`                                             | Local open-weight text, coding, vision                                                                         | No software quota locally (hardware/VRAM bound; `503` if queue full).                                                                                                                                                                                                   | Requires `OLLAMA_ORIGINS` env var for browser access; ideal on Desktop.                                                                                                                    |

### Capability Matrix Rule

`packages/providers` maintains a dated capability catalogue (`verifiedAt` timestamp). Image Studio never routes image-generation prompts to text-only models; Document Mode validates file types, sizes, and vision/document capabilities before sending.

---

## 6. Core Data Entities (Summary)

- **Provider:** `id`, `displayName`, `documentationUrl`, `enabled`, `capabilities`
- **Connection:** `id`, `providerId`, `ownerScope` (`local-user | gateway-shared`), `label`, `secureCredentialReference`, `enabled`, `priority`, `status`, `lastValidatedAt`, `lastErrorCategory`
- **Model:** `id`, `providerId`, `providerModelId`, `displayName`, `capabilities`, `contextWindow?`, `pricing?`, `freeTier?`, `verifiedAt`, `status`
- **UsageEvent:** `id`, `timestamp`, `connectionId`, `providerId`, `modelId`, `promptTokens?`, `completionTokens?`, `totalTokens?`, `tokenSource` (`provider-reported | estimated`), `requestCount`, `latencyMs`, `status`, `fallbackReason?`, `estimatedCost?`
- **Conversation & Message:** `id`, `title`, `mode` (`manual | auto | smart`), `selectedModel?`, `attachments`, `providerId?`, `modelId?`, `usageEventId?`, `createdAt`
