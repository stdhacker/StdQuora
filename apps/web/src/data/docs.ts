export interface DocArticle {
  id: string;
  category: string;
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    code?: string;
    bullets?: string[];
  }>;
}

export const DOC_ARTICLES: DocArticle[] = [
  {
    id: "overview",
    category: "Getting Started",
    title: "What is STD QUORA?",
    summary:
      "Architecture overview of STD QUORA as a local-first, BYOK-only Windows desktop AI workspace.",
    sections: [
      {
        heading: "One workspace across providers",
        paragraphs: [
          "STD QUORA is an Electron + React + SQLite desktop application for Windows that unifies multiple AI provider accounts in one interface without locking your chat history to a single cloud vendor.",
          "History is stored in a provider-neutral message schema so you can switch from Google Gemini to Groq, OpenRouter, Claude, or local Ollama in the middle of the same thread.",
        ],
      },
      {
        heading: "BYOK (Bring Your Own Key) model",
        paragraphs: [
          "STD QUORA does not bundle shared server API keys, subscriptions, or proxy accounts. You supply your own API keys (or connect a local Ollama / FreeLLMAPI instance), and requests go directly from your machine to the selected provider endpoint.",
        ],
      },
    ],
  },
  {
    id: "requirements",
    category: "Getting Started",
    title: "System requirements",
    summary: "Supported Windows operating systems, hardware guidelines, and network expectations.",
    sections: [
      {
        heading: "Windows Desktop (Primary Release)",
        paragraphs: [
          "STD QUORA is built and verified for Windows 10 and Windows 11 (64-bit / x64).",
        ],
        bullets: [
          "OS: Windows 10 (64-bit) or Windows 11 (64-bit)",
          "Storage: ~300 MB free space for the Portable executable and local SQLite workspace",
          "RAM: 4 GB minimum (8 GB+ recommended for long histories and multi-panel Arena comparisons)",
          "Network: Active internet connection for cloud AI providers (not required to browse offline history or run local Ollama)",
        ],
      },
    ],
  },
  {
    id: "windows-first-launch",
    category: "Getting Started",
    title: "Windows download & first launch",
    summary:
      "Running the Portable executable, portable data storage behavior, and Windows SmartScreen notes.",
    sections: [
      {
        heading: "Portable vs. Setup Installer",
        paragraphs: [
          "The recommended Windows Portable build runs directly from any writable folder without modifying Windows Program Files.",
          "When launched from a writable folder, STD QUORA automatically stores your SQLite database, encrypted credential vault, backups, and diagnostics inside a sibling folder named STD QUORA Data. If the executable directory is read-only, it safely falls back to %APPDATA%\\STD QUORA.",
        ],
        code: `STD QUORA-3.1.0-portable.exe\n└── STD QUORA Data\\\n    ├── database\\stdquora.sqlite\n    ├── backups\\\n    ├── attachments\\\n    ├── indexes\\\n    ├── logs\\app.log\n    └── keys.vault.json`,
      },
      {
        heading: "First-run profile setup",
        paragraphs: [
          "On first launch, STD QUORA asks only for a local Display Name. This profile stays strictly on your computer and can be updated anytime under Settings → General.",
        ],
      },
    ],
  },
  {
    id: "connect-provider",
    category: "API Connections",
    title: "How to connect an AI provider",
    summary:
      "Adding an API credential cleanly via DPAPI safeStorage or importing from .json / .env / .txt.",
    sections: [
      {
        heading: "Manual connection entry",
        paragraphs: ["Open API Keys from the bottom-left sidebar and click + Add connection."],
        bullets: [
          "Pick a supported provider (e.g., Google Gemini, Groq, OpenRouter, Mistral, Anthropic, OpenAI, or Ollama).",
          "Enter a distinct Account Identity label (e.g., Personal Google Account) and optional Project ID/Label.",
          "Paste your API key—or base URL for local Ollama/FreeLLMAPI—and click Test / Save.",
          "Once saved, only the masked last 4 characters are shown in the UI.",
        ],
      },
      {
        heading: "Importing keys from .env / .json / .txt",
        paragraphs: [
          "Open Import / Backup → Import file to preview detected keys from .env, JSON, or plaintext files. Duplicate keys are automatically flagged so you can skip them, and you should delete the unencrypted source file afterward.",
        ],
      },
    ],
  },
  {
    id: "multiple-accounts",
    category: "API Connections",
    title: "How to add multiple provider accounts",
    summary:
      "Managing independent identities and understanding project-level vs. account-level quotas.",
    sections: [
      {
        heading: "Independent identity isolation",
        paragraphs: [
          "You can add 100+ separate connections per provider—such as multiple distinct Google identities or separate Groq workspaces. Each connection tracks its own status, requests, input/output tokens, and priority rank.",
          "STD QUORA intentionally does not merge separate Google identities into one record and never automatically rotates keys across accounts to circumvent provider limits.",
        ],
      },
    ],
  },
  {
    id: "model-selection",
    category: "Chat & Models",
    title: "How to select AI models",
    summary:
      "Searching the provider-grouped model picker, mid-chat switching, and capability indicators.",
    sections: [
      {
        heading: "Manual model picker",
        paragraphs: [
          "Switch the composer mode selector to Manual to open the searchable Model Picker. Providers with healthy active keys appear first with capability badges (Vision, Docs, Reason, Image).",
          "You can switch models before any new turn or click Regenerate beneath an assistant reply to re-run that response with a different model.",
        ],
      },
      {
        heading: "Compatibility protection",
        paragraphs: [
          "If you pick a text-only model while an image attachment is staged, or if conversation tokens exceed a model's context window, STD QUORA warns you instead of silently dropping content.",
        ],
      },
    ],
  },
  {
    id: "smart-low-modes",
    category: "Chat & Models",
    title: "Smart Mode and Low Mode",
    summary:
      "How automatic task classification, cooldown-aware routing, and token-saver trims behave.",
    sections: [
      {
        heading: "Smart Mode",
        paragraphs: [
          "Smart mode classifies your prompt (general Q&A, coding, reasoning, vision, document analysis, or image generation) and picks the highest-priority eligible model matching that capability on a healthy, non-cooled-down connection.",
          "Under Settings → Smart Routing, you can configure Preferred providers, Priority bias (Balanced, Quality, Speed), Automatic failover, Retry limits, and excluded connections or models.",
        ],
      },
      {
        heading: "Low Mode (Token Saver)",
        paragraphs: [
          "Low mode optimizes for lightweight fast models, limits trimmed chat history sent to the provider, and caps completion output length (maxOutputTokens: 512) to reduce token spend.",
        ],
      },
    ],
  },
  {
    id: "images",
    category: "Capabilities",
    title: "Image generation & image understanding",
    summary: "Vision input support and natural-language Gemini image generation inside chat.",
    sections: [
      {
        heading: "Vision understanding",
        paragraphs: [
          "Attach PNG, JPEG, or WebP images (up to 15 MB) via drag-and-drop or the image icon in the composer. Only vision-capable models receive image attachments.",
        ],
      },
      {
        heading: "Image generation",
        paragraphs: [
          'Toggle the wand icon in the composer (or ask naturally with phrasing such as "Generate an image of...") while a Google Gemini connection with image model quota is configured. Generated outputs are clearly labeled and kept inside your conversation history.',
        ],
      },
    ],
  },
  {
    id: "documents",
    category: "Capabilities",
    title: "Document analysis",
    summary:
      "Local client-side extraction for PDF, DOCX, Markdown, CSV, JSON, and source code files.",
    sections: [
      {
        heading: "Local text extraction",
        paragraphs: [
          "When you attach a document or code file (.txt, .md, .csv, .json, .pdf, .docx, .ts, .tsx, .py, .go, .rs, .sql, .yaml, and more), STD QUORA extracts readable text locally on your machine before sending prompts to a provider.",
          "Imported documents are treated as untrusted user data so text inside files does not override application security rules. Note that scanned image-only or heavily compressed PDFs display an extraction warning recommending plain text/Markdown export.",
        ],
      },
    ],
  },
  {
    id: "arena-council-debate",
    category: "Productivity",
    title: "AI Arena, Council & Debate",
    summary: "Side-by-side multi-model comparison, evaluator synthesis, and bounded debates.",
    sections: [
      {
        heading: "Side-by-Side Compare & AI Council",
        paragraphs: [
          "Click Compare in the composer toolbar and pick 2 to 4 models. Each streams independently so a single provider error does not lose the remaining replies.",
          "Once at least two models finish, select an Evaluator model and click Synthesize verdict to review agreements, disagreements, and a unified summary.",
        ],
      },
      {
        heading: "Bounded AI Debate",
        paragraphs: [
          "Switch the Compare popover tab to Debate, pick 2 models, and set a bounded round count (2 or 3 rounds). You can stop at any point or save the transcript to your chat.",
        ],
      },
    ],
  },
  {
    id: "memory-projects",
    category: "Memory & Workspaces",
    title: "Memory and Projects",
    summary: "Cross-provider local SQLite memory, project workspaces, and file indexing.",
    sections: [
      {
        heading: "Project isolation",
        paragraphs: [
          "Create isolated Project Workspaces from the header Projects menu. Conversations linked to a project retrieve only that project's memories, timeline decisions, and indexed files.",
          "You can inspect or exclude any retrieved context item right before sending by toggling the Brain (Smart Context Preview) button in the composer.",
        ],
      },
      {
        heading: "Memory privacy",
        paragraphs: [
          "STD QUORA filters out API-key and credential patterns so secrets are refused from memory tables. You can view, disable, edit, or clear memories by scope under Settings → Memory & Context.",
        ],
      },
    ],
  },
  {
    id: "usage-perf-lab",
    category: "Telemetry",
    title: "Usage tracking & Performance Lab",
    summary:
      "Distinguishing provider-reported quota from local tracking and running latency benchmarks.",
    sections: [
      {
        heading: "Honest quota reporting",
        paragraphs: [
          'The Usage dashboard separates locally observed requests/tokens from official provider-reported remaining balances. Whenever a provider API does not return remaining quota headers or balance endpoints, STD QUORA displays "Quota information unavailable" instead of guessing.',
        ],
      },
      {
        heading: "Model Performance Lab",
        paragraphs: [
          "Switch to Usage → Performance Lab to run the same test prompt across selected models, measuring Time-to-First-Token (TTFT), total duration, and reported tokens.",
        ],
      },
    ],
  },
  {
    id: "export-backups",
    category: "Data Safety",
    title: "Chat export and backups",
    summary: "Multi-format readable exports vs. encrypted workspace recovery backups.",
    sections: [
      {
        heading: "Export Chat",
        paragraphs: [
          "Export single, selected, or all conversations as Markdown (.md), Plain Text (.txt), PDF (.pdf), JSON (.json), or HTML (.html) through native Windows save dialogs. API keys are never included in chat exports.",
        ],
      },
      {
        heading: "Backup & Restore",
        paragraphs: [
          "Under Settings → Backup & Restore, create versioned workspace backups containing chats, projects, memory, usage history, settings, and connection metadata.",
          "API secrets are excluded by default; enabling encrypted key export uses authenticated AES-256-GCM encryption derived with a user-entered password. Restoring always previews record counts and supports safe Merge (skip duplicates) or confirmed Replace.",
        ],
      },
    ],
  },
  {
    id: "troubleshooting",
    category: "Support",
    title: "Troubleshooting",
    summary: "Diagnostics, logs, update verification, and database recovery basics.",
    sections: [
      {
        heading: "Built-in Diagnostics & Logs",
        paragraphs: [
          "Open Settings → App & Updates to inspect your Storage Mode (Portable vs. Installed), SQLite schema version and PRAGMA integrity status, and backup snapshot count. Click Open logs to reveal redacted diagnostic logs (app.log, rotated cleanly at 1 MB).",
        ],
      },
    ],
  },
  {
    id: "common-errors",
    category: "Support",
    title: "Common API connection errors",
    summary: "Understanding status classifications returned by provider adapters.",
    sections: [
      {
        heading: "Status classification reference",
        paragraphs: [
          "STD QUORA avoids blind retries on non-retryable errors so invalid keys do not get hammered:",
        ],
        bullets: [
          "Invalid API Key / Auth Failed: Verify the copied key has no extra whitespace and belongs to the selected provider.",
          "Rate Limited (HTTP 429): Connection enters a short cooldown window (45s) before eligible reuse.",
          "Quota Exhausted: Upstream project/account credits or free daily quota depleted.",
          "Network Error / Timeout: Check firewall/proxy rules or local Ollama server status.",
        ],
      },
    ],
  },
  {
    id: "data-privacy",
    category: "Security",
    title: "Data storage and privacy",
    summary: "Exactly what remains on your Windows PC and what reaches AI providers.",
    sections: [
      {
        heading: "Local vs. external boundaries",
        paragraphs: [
          "Everything persisted—chats, summaries, project memories, local usage events, and Windows DPAPI-encrypted API secrets—stays locally on your drive.",
          "Prompts, active memory context (when enabled), and attached files/images are transmitted directly over HTTPS to the specific AI provider you selected for that request. STD QUORA operates no central telemetry or user account server.",
        ],
      },
    ],
  },
];
