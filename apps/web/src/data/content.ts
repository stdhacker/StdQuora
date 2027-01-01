import { APP_CONFIG } from "@std-quora/shared";

export interface WebsiteProviderItem {
  id: string;
  name: string;
  protocol: string;
  quotaScope: string;
  requiresKey: boolean;
  supportsCustomEndpoint: boolean;
  summary: string;
  limitsNote: string;
  docsUrl: string;
  keysUrl: string;
}

export const WEBSITE_PROVIDERS: WebsiteProviderItem[] = [
  {
    id: "google-gemini",
    name: "Google Gemini",
    protocol: "Native Gemini REST & SSE",
    quotaScope: "Project",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary:
      "Text, coding, vision understanding, document context, and Gemini image generation via official endpoints.",
    limitsNote:
      "Rate limits (RPM/TPM/RPD) apply per Google Cloud or AI Studio project. Check Google AI Studio for project quotas.",
    docsUrl: "https://ai.google.dev/gemini-api/docs",
    keysUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "groq",
    name: "Groq",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary:
      "Fast inference on open-weight models such as Llama 3.3 70B, Llama 3.1 8B Instant, and GPT-OSS models.",
    limitsNote:
      "Organization/account-wide RPM and TPD caps apply. Live rate-limit headers are captured when returned.",
    docsUrl: "https://console.groq.com/docs",
    keysUrl: "https://console.groq.com/keys",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary:
      "Access multiple upstream models and :free model pools through one account-scoped OpenRouter API key.",
    limitsNote:
      "Account-wide free-pool limits depend on your OpenRouter credit tier and upstream availability.",
    docsUrl: "https://openrouter.ai/docs",
    keysUrl: "https://openrouter.ai/settings/keys",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary: "Mistral Large, Small, and Codestral endpoints using your own Mistral API account.",
    limitsNote:
      "Organization spend-tier limits apply; Mistral API usage requires billing enabled on console.mistral.ai.",
    docsUrl: "https://docs.mistral.ai",
    keysUrl: "https://console.mistral.ai/api-keys",
  },
  {
    id: "anthropic",
    name: "Anthropic (Claude)",
    protocol: "Native Anthropic Messages API",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary:
      "Claude reasoning, coding, and vision workflows connected directly with your Anthropic key.",
    limitsNote:
      "Prepaid API credits required; organization-level RPM, ITPM, and OTPM rate limits apply.",
    docsUrl: "https://docs.anthropic.com",
    keysUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "openai",
    name: "OpenAI",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: true,
    summary:
      "Connect your OpenAI account or custom OpenAI-compatible proxy URL on Windows desktop.",
    limitsNote: "Organization-level usage tiers and billing credits controlled by OpenAI.",
    docsUrl: "https://platform.openai.com/docs",
    keysUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary: "DeepSeek Chat and reasoning models using your own topped-up API key.",
    limitsNote: "Requires funded balance on platform.deepseek.com; subject to concurrency limits.",
    docsUrl: "https://api-docs.deepseek.com",
    keysUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "cerebras",
    name: "Cerebras",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary: "Low-latency inference for open-weight Llama and Qwen models.",
    limitsNote: "Developer/trial tier RPM and daily token caps enforced by Cerebras.",
    docsUrl: "https://inference-docs.cerebras.ai",
    keysUrl: "https://cloud.cerebras.ai",
  },
  {
    id: "cohere",
    name: "Cohere",
    protocol: "OpenAI-Compatible",
    quotaScope: "Account",
    requiresKey: true,
    supportsCustomEndpoint: false,
    summary: "Command series models connected via Cohere's compatibility endpoint.",
    limitsNote: "Evaluation/trial keys and production plans follow Cohere monthly and RPM caps.",
    docsUrl: "https://docs.cohere.com",
    keysUrl: "https://dashboard.cohere.com/api-keys",
  },
  {
    id: "freellmapi",
    name: "FreeLLMAPI",
    protocol: "OpenAI-Compatible",
    quotaScope: "Local / Self-Hosted",
    requiresKey: false,
    supportsCustomEndpoint: true,
    summary:
      "Connect a self-hosted FreeLLMAPI router instance (default http://localhost:8000/v1, editable).",
    limitsNote: "Controlled entirely by your local/self-hosted FreeLLMAPI server configuration.",
    docsUrl: "https://freellmapi.co",
    keysUrl: "https://freellmapi.co",
  },
  {
    id: "ollama",
    name: "Ollama (Local)",
    protocol: "OpenAI-Compatible (Local)",
    quotaScope: "Local Hardware",
    requiresKey: false,
    supportsCustomEndpoint: true,
    summary:
      "Run open-weight models like Llama 3.2, Qwen 2.5, or DeepSeek R1 locally on your own GPU or CPU.",
    limitsNote: "No cloud API key required; performance depends strictly on your local hardware.",
    docsUrl: "https://ollama.com",
    keysUrl: "https://ollama.com/download",
  },
];

export interface ScreenshotItem {
  id: string;
  title: string;
  caption: string;
  src: string;
  alt: string;
}

const baseUrl = import.meta.env.BASE_URL || "/";

export const WEBSITE_SCREENSHOTS: ScreenshotItem[] = [
  {
    id: "chat",
    title: "Unified Chat, Personas & Routing",
    caption:
      "Switch between Smart, Low, and Manual modes, pick custom system personas, link chats to Projects, and inspect syntax-highlighted code blocks.",
    src: `${baseUrl}screenshots/01-chat-workspace.png`,
    alt: "STD QUORA v3.1.0 desktop chat workspace showing SQLite architecture answer and composer modes",
  },
  {
    id: "connections",
    title: "Isolated API Accounts & Health",
    caption:
      "Manage multiple separate Google, Groq, OpenRouter, and local Ollama connections with DPAPI safeStorage encryption, priority ordering, and connection diagnostics.",
    src: `${baseUrl}screenshots/02-api-connections.png`,
    alt: "STD QUORA v3.1.0 API Keys and Connections manager displaying grouped independent accounts",
  },
  {
    id: "usage",
    title: "Usage Intelligence & Honest Telemetry",
    caption:
      "Track requests, input/output tokens, and Performance Lab benchmarks per connection while clearly marking unavailable provider quotas.",
    src: `${baseUrl}screenshots/03-usage-analytics.png`,
    alt: "STD QUORA v3.1.0 Usage Intelligence overview displaying token counters and per-account telemetry",
  },
  {
    id: "settings",
    title: "Portable Mode, SQLite & Release Checks",
    caption:
      "Inspect SQLite v2 integrity, local backup count, portable data folder location, and SHA-512 verified GitHub update status.",
    src: `${baseUrl}screenshots/04-settings-personas.png`,
    alt: "STD QUORA v3.1.0 Application and Updates diagnostics panel showing Portable mode and SQLite v2 schema",
  },
];

export interface FeatureCardItem {
  title: string;
  description: string;
  status: "available" | "planned";
  category: string;
}

export const WEBSITE_FEATURES: FeatureCardItem[] = [
  {
    title: "Multi-Provider BYOK Workspace",
    description:
      "Connect Google Gemini, Groq, OpenRouter, Mistral, Anthropic, OpenAI, DeepSeek, Cerebras, Cohere, FreeLLMAPI, and local Ollama from one desktop app.",
    status: "available",
    category: "Core Engine",
  },
  {
    title: "100+ Independent Account Records",
    description:
      "Keep separate Google accounts, Gemini projects, and provider keys isolated with their own labels, priorities, and telemetry—never rotating keys to evade limits.",
    status: "available",
    category: "Accounts",
  },
  {
    title: "Manual, Smart & Low Routing Modes",
    description:
      "Pin an exact model in Manual mode, let Smart classify tasks across healthy connections, or use Low mode to trim history and cap response length.",
    status: "available",
    category: "Routing",
  },
  {
    title: "Mid-Chat Switching & Regeneration",
    description:
      "Switch models between turns, regenerate any assistant reply with another provider/model, and receive compatibility warnings before incompatible context drops.",
    status: "available",
    category: "Core Engine",
  },
  {
    title: "AI Arena, Council Synthesis & Debate",
    description:
      "Compare 2–4 models side-by-side in parallel, ask an Evaluator model to synthesize differences, or run bounded 2–3 round debates with a Stop control.",
    status: "available",
    category: "Multi-Model",
  },
  {
    title: "Images & Local Document Extraction",
    description:
      "Attach images for vision-capable models, generate images via Gemini image models inside chat, and extract text locally from PDF, DOCX, TXT, MD, CSV, and code files.",
    status: "available",
    category: "Files & Media",
  },
  {
    title: "Provider-Independent SQLite Memory",
    description:
      "Store chats, project workspaces, indexed project files, timeline decisions, and incremental summaries locally in SQLite so switching providers keeps your context.",
    status: "available",
    category: "Memory",
  },
  {
    title: "Prompt Library, Workflows & Diff Preview",
    description:
      "Save {{variable}} prompt templates (inserted into the composer without auto-sending), chain linear workflow steps, and review line-by-line code diffs safely.",
    status: "available",
    category: "Productivity",
  },
  {
    title: "Usage Analytics & Performance Lab",
    description:
      "Inspect per-connection request/token history and run user-triggered TTFT/latency comparisons across configured models without fabricating unavailable provider quotas.",
    status: "available",
    category: "Telemetry",
  },
  {
    title: "Windows Portable & DPAPI Security",
    description:
      "Run directly from the Portable EXE with data saved beside the binary in STD QUORA Data, encrypted API credentials via Windows safeStorage, and Alt+Space Quick Ask.",
    status: "available",
    category: "Desktop",
  },
  {
    title: "5-Format Export & Encrypted Backups",
    description:
      "Export conversations cleanly as Markdown, TXT, PDF, JSON, or HTML via native Windows dialogs, and back up or restore workspace data (optionally AES-256-GCM encrypted).",
    status: "available",
    category: "Portability",
  },
  {
    title: "Live Web Search in Research Mode",
    description:
      "Research Mode currently runs offline 3-stage synthesis using configured model knowledge and displays an offline disclosure; live web search & URL fetching remain future work.",
    status: "planned",
    category: "Planned",
  },
  {
    title: "Optional Shared Gateway & macOS / Linux",
    description:
      "STD QUORA is Windows-first and BYOK-only today. macOS/Linux packages and optional Cloudflare Workers shared keys are deferred for future releases.",
    status: "planned",
    category: "Roadmap",
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Download & run STD QUORA Portable",
    detail:
      "Download STD.QUORA-3.1.0-portable.exe directly on Windows—no mandatory installation required. On first run, choose a local profile display name.",
  },
  {
    step: "02",
    title: "Connect your own provider API keys",
    detail:
      "Open API Keys and add individual accounts from Gemini, Groq, OpenRouter, Mistral, Anthropic, OpenAI, or local Ollama—stored via Windows DPAPI safeStorage.",
  },
  {
    step: "03",
    title: "Choose Smart, Low, or Manual mode",
    detail:
      "Let Smart mode pick an eligible healthy model for your prompt, use Low mode to conserve tokens, or switch to Manual to select a specific provider model.",
  },
  {
    step: "04",
    title: "Chat, compare in Arena & attach files",
    detail:
      "Stream replies, switch models mid-conversation, run 2–4 model comparisons, index files into Projects, or press Alt+Space anywhere for Quick Ask.",
  },
  {
    step: "05",
    title: "Review local usage & back up anytime",
    detail:
      "Inspect per-account token consumption, export conversations to PDF/Markdown/JSON/HTML, and create local SQLite or workspace backup snapshots.",
  },
];

export const WEBSITE_LINKS = {
  repo: `https://github.com/${APP_CONFIG.githubRepo}`,
  issues: `https://github.com/${APP_CONFIG.githubRepo}/issues`,
  releases: `https://github.com/${APP_CONFIG.githubRepo}/releases`,
  newIssue: `https://github.com/${APP_CONFIG.githubRepo}/issues/new`,
};
