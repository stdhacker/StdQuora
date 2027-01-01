<div align="center">

<img src="apps/web/public/icon.svg" alt="STD QUORA Logo" width="84" height="84" />

# STD QUORA

**Private Multi-Provider AI Desktop, Android & Web Studio — BYOK Security, Local-First Memory & Quota Intelligence**

[![Download STD QUORA v3.1.0 Setup](<https://img.shields.io/badge/Download_v3.1.0_(Windows_Setup_.exe)-16a34a?style=for-the-badge&logo=windows&logoColor=white>)](https://github.com/stdhacker/StdQuora/releases/download/v3.1.0/STD.QUORA-Setup-3.1.0.exe)
[![Download STD QUORA v3.1.0 Portable](<https://img.shields.io/badge/Download_v3.1.0_(Windows_Portable_.exe)-059669?style=for-the-badge&logo=windows&logoColor=white>)](https://github.com/stdhacker/StdQuora/releases/download/v3.1.0/STD.QUORA-3.1.0-portable.exe)
[![Download STD QUORA v3.1.0 APK](<https://img.shields.io/badge/Download_v3.1.0_(Android_.apk)-15803d?style=for-the-badge&logo=android&logoColor=white>)](https://github.com/stdhacker/StdQuora/releases/download/v3.1.0/STD-QUORA-v3.1.0-Android-Signed.apk)

</div>

---

## What is STD QUORA?

**STD QUORA** is a fast, privacy-first multi-provider AI workspace built for users who run multiple free-tier or BYOK (Bring Your Own Key) accounts across Gemini, Groq, OpenRouter, Mistral, Anthropic, OpenAI-compatible endpoints, and more — all inside one unified interface across **Windows Desktop**, **Android**, and **Web**.

Instead of scattering prompts across browser tabs or leaking credentials, every API key stays encrypted on your device (`Windows DPAPI safeStorage` on Desktop, secure storage on Android), and every chat, summary, and project memory lives locally in **SQLite**.

---

## Download & Quick Start

1. Open [**Releases**](../../releases) on the right sidebar and download:
   - **Windows Installer:** `STD QUORA-Setup-3.1.0.exe` _(adds Start Menu & Desktop shortcuts)_
   - **Windows Portable:** `STD QUORA-3.1.0-portable.exe` _(stores data beside the EXE in `STD QUORA Data/`)_
   - **Android App:** `STD-QUORA-v3.1.0-Android-Signed.apk` _(signed release APK)_
2. Launch the app and enter your **Display Name** to create your local workspace profile.
3. Go to **API Keys → Add connection** _(or **Import file** / **Restore backup**)_ to connect your own API key(s) from Google Gemini, Groq, OpenRouter, Mistral, Anthropic, etc.
4. Start chatting right away:
   - Pick **Smart** (auto-picks the best healthy model + connection), **Low** (token-saver mode), or **Manual** (pin a specific model).
   - Toggle **Compare** in the composer to test **2–4 models side-by-side** in **Arena Mode**.
   - Press **`Alt+Space`** anytime on Windows to open the floating **Quick Ask** mini-window.

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <strong>Unified Chat, Personas &amp; Arena Composer</strong><br />
      <img src="docs/screenshots/01-chat-workspace.png" alt="STD QUORA Chat Workspace" />
    </td>
    <td width="50%">
      <strong>Multi-Account API Keys &amp; Health Monitoring</strong><br />
      <img src="docs/screenshots/02-api-connections.png" alt="STD QUORA API Keys and Connections" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Usage Intelligence &amp; Token Analytics</strong><br />
      <img src="docs/screenshots/03-usage-analytics.png" alt="STD QUORA Usage Analytics" />
    </td>
    <td width="50%">
      <strong>Chat Controls &amp; System Personas</strong><br />
      <img src="docs/screenshots/04-settings-personas.png" alt="STD QUORA Settings and Personas" />
    </td>
  </tr>
</table>

---

## Key Highlights

- **100+ Independent Account & Project Connections:** Add multiple separate Google accounts, Gemini projects, Groq keys, and OpenRouter keys cleanly. Each identity keeps its own label, health status, priority, and token telemetry — never merging separate accounts or rotating keys to bypass provider limits.
- **Smart Quota-Aware Routing & Failover:** Automatically chooses the best healthy model and connection for your prompt (**Smart**), trims history to save tokens (**Low**), or locks a specific model (**Manual**). Switch models mid-conversation or click **Regenerate** to compare with another model anytime.
- **Arena Mode, AI Council & Bounded Debate:** Toggle **Compare**, choose 2 to 4 models, stream parallel responses, synthesize a verdict with an **Evaluator** model, or run a bounded **2–3 round AI Debate**.
- **Prompt Library, Workflows & Code Diff Preview:** Save reusable `{{variable}}` prompt templates, chain multi-step workflows (`{{prev}}`), run structured offline Research briefs, and inspect line-by-line code diffs safely before applying edits.
- **Local-First SQLite Memory & Project Knowledge Base:** Conversations, project workspaces, indexed project files, extracted facts/preferences, and incremental summaries are stored offline in SQLite (`STD QUORA Data/` in Portable mode or `%APPDATA%\STD QUORA\` when installed).
- **Custom System Personas:** Switch per-chat or default personas (`STD QUORA`, `Cybersecurity & Code Auditor`, `Concise Senior Engineer`, `Hinglish Tutor`) or create, duplicate, and edit your own reusable system prompts in Settings.
- **Global Quick Ask (`Alt+Space`) & Command Palette (`Ctrl+Shift+P`):** Summon a compact always-on-top prompt window from anywhere on Windows, or jump across views and themes instantly via keyboard.
- **Usage Intelligence & Model Performance Lab:** Daily, weekly, and monthly SVG area charts, per-connection token/request breakdown separating **provider-reported quota** from **local tracked usage**, and a latency/TTFT **Performance Lab**.
- **Multi-Format Export & Encrypted Backups:** Export chats cleanly to `.md`, `.txt`, `.pdf`, `.json`, or `.html` (with optional retention timers per chat), and create/restore versioned backups with optional password-encrypted (`AES-256-GCM` + `PBKDF2-SHA256`) credential bundles.

---

## Supported Providers & Shortcuts

### Keyboard Shortcuts

|        Shortcut        | Action                                                        |
| :--------------------: | :------------------------------------------------------------ |
|   **`Alt + Space`**    | Toggle Floating **Quick Ask** Mini-Window _(Windows Desktop)_ |
| **`Ctrl + Shift + P`** | Open **Command Palette**                                      |
|     **`Ctrl + N`**     | Start New Chat                                                |
|     **`Ctrl + K`**     | Search Chat History _(full-text snippets)_                    |
|       **`Esc`**        | Close Active Modal / Palette                                  |

### Built-In Provider Adapters

| Provider                                                                | Support                 | Capabilities                              |
| :---------------------------------------------------------------------- | :---------------------- | :---------------------------------------- |
| **Google Gemini**                                                       | Native REST & Streaming | Text, Vision, Documents, Image Generation |
| **Groq**                                                                | OpenAI-Compatible       | High-speed Llama / Open Models            |
| **OpenRouter**                                                          | OpenAI-Compatible       | Multi-model Router + Free Tier Models     |
| **Mistral AI**                                                          | OpenAI-Compatible       | Mistral Large / Codestral / Small         |
| **Anthropic Claude**                                                    | Native Messages API     | Claude Reasoning, Vision & Code           |
| **Cerebras / Together / DeepSeek / NVIDIA NIM / Hugging Face / Custom** | OpenAI-Compatible       | Bring any compatible endpoint & models    |

---

## Developer Setup & Protected Release Vault

> **Note:** Two core runtime files ([`embeddedVault.ts`](packages/ui/src/config/embeddedVault.ts) and [`router.ts`](packages/core/src/router.ts)) are encrypted in `.stdq-repo-vault.enc` (`AES-256-GCM` + `PBKDF2-SHA256`). Contributors can inspect architecture and run static checks anytime; building working releases requires the maintainer key (`STDQ_REPO_KEY`).

```bash
# 1. Install workspace dependencies (Node.js 24 LTS + pnpm 10)
pnpm install

# 2. Unlock protected files (requires maintainer key via prompt or STDQ_REPO_KEY)
node scripts/repo-vault.mjs unlock

# 3. Verify, test, and build all shells (Web, Desktop, Android bundle, Gateway)
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm security:scan

# 4. Package Windows Installer + Portable EXE
pnpm --filter @std-quora/desktop package:win

# 5. Lock protected files before committing
node scripts/repo-vault.mjs lock
```

### Automated GitHub Releases (Windows EXE + Signed Android APK)

1. Add `STDQ_REPO_KEY` plus your Android signing secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) under **Repo Settings → Secrets and variables → Actions**.
2. Push a version tag (`git tag v3.1.0 && git push origin v3.1.0`) or run **Actions → Release All Platforms**.

---

<div align="center">

**Designed & Developed by [Nitesh](https://github.com/stdhacker)** · [GitHub](https://github.com/stdhacker) · [LinkedIn](https://linkedin.com/in/stdnitesh) · [Telegram](https://t.me/stdhackerbot) · [Instagram (`@n1tesh_0x`)](https://instagram.com/n1tesh_0x)

</div>
