export interface ProviderMetadata {
  id: string;
  displayName: string;
  kind: "gemini" | "openai-compatible" | "anthropic";
  defaultBaseUrl: string;
  supportsCustomBaseUrl: boolean;
  requiresKey: boolean;
  documentationUrl: string;
  apiKeyDocsUrl: string;
  quotaScope: "project" | "account" | "key" | "local";
  freeModelsSummary: string;
  accountLimitSummary: string;
  envVarHints: string[];
}

export const PROVIDER_REGISTRY: ProviderMetadata[] = [
  {
    id: "google-gemini",
    displayName: "Google Gemini",
    kind: "gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://ai.google.dev/gemini-api/docs",
    apiKeyDocsUrl: "https://aistudio.google.com/apikey",
    quotaScope: "project",
    freeModelsSummary:
      "Free tier on Flash & Flash-Lite models (e.g., gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-3-flash-preview). Pro preview models may have 0 free quota.",
    accountLimitSummary:
      "Limits (RPM/TPM/RPD) apply per Google Cloud / AI Studio project, not per key. Daily quotas reset midnight PT; check aistudio.google.com/rate-limit.",
    envVarHints: ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GEMINI_API_KEY"],
  },
  {
    id: "groq",
    displayName: "Groq",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://console.groq.com/docs",
    apiKeyDocsUrl: "https://console.groq.com/keys",
    quotaScope: "account",
    freeModelsSummary:
      "Free tier open models: openai/gpt-oss-120b, openai/gpt-oss-20b, llama-3.3-70b-versatile, llama-3.1-8b-instant (refresh live via /models).",
    accountLimitSummary:
      "Org-wide per model (~10 RPM, 100 RPD, 8,000 TPM, 200,000 TPD on Free Plan). Remaining quota returned via x-ratelimit-* headers.",
    envVarHints: ["GROQ_API_KEY"],
  },
  {
    id: "openrouter",
    displayName: "OpenRouter",
    kind: "openai-compatible",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://openrouter.ai/docs",
    apiKeyDocsUrl: "https://openrouter.ai/settings/keys",
    quotaScope: "account",
    freeModelsSummary:
      "Free router openrouter/free + rotating :free models (e.g., Nemotron / GLM / open weights; filter live /models by pricing=0).",
    accountLimitSummary:
      "Account-wide :free pool: 20 RPM and 50 RPD (<$10 lifetime credits) or 1,000 RPD (≥$10 credits). Per-key spend available via /api/v1/key.",
    envVarHints: ["OPENROUTER_API_KEY"],
  },
  {
    id: "mistral",
    displayName: "Mistral AI",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://docs.mistral.ai",
    apiKeyDocsUrl: "https://console.mistral.ai/api-keys",
    quotaScope: "account",
    freeModelsSummary:
      "Mistral Free mode covers web Studio/Vibe; API calls require Pay-as-you-go billing (free accounts return HTTP 402 on API calls).",
    accountLimitSummary:
      "Organization-wide spend-tier TPM and RPS limits. Track remaining headers via x-ratelimit-remaining-*.",
    envVarHints: ["MISTRAL_API_KEY"],
  },
  {
    id: "freellmapi",
    displayName: "FreeLLMAPI",
    kind: "openai-compatible",
    defaultBaseUrl: "http://localhost:8000/v1",
    supportsCustomBaseUrl: true,
    requiresKey: false,
    documentationUrl: "https://freellmapi.co",
    apiKeyDocsUrl: "https://freellmapi.co",
    quotaScope: "local",
    freeModelsSummary:
      "Open-source self-hosted OpenAI-compatible router pooling your configured free provider endpoints (default http://localhost:8000/v1, editable).",
    accountLimitSummary:
      "Depends on your local FreeLLMAPI instance and its upstream free-tier providers.",
    envVarHints: ["FREELLMAPI_API_KEY", "FREELLAMAPI_API_KEY"],
  },
  {
    id: "openai",
    displayName: "OpenAI",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.openai.com/v1",
    supportsCustomBaseUrl: true,
    requiresKey: true,
    documentationUrl: "https://platform.openai.com/docs",
    apiKeyDocsUrl: "https://platform.openai.com/api-keys",
    quotaScope: "account",
    freeModelsSummary:
      "No permanent free API tier (billing credits or eligible Free tier regions only).",
    accountLimitSummary:
      "Organization-level RPM, TPM, and monthly spend tiers. Note: direct browser CORS is blocked; Desktop & Gateway supported.",
    envVarHints: ["OPENAI_API_KEY"],
  },
  {
    id: "anthropic",
    displayName: "Anthropic (Claude)",
    kind: "anthropic",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://docs.anthropic.com",
    apiKeyDocsUrl: "https://console.anthropic.com/settings/keys",
    quotaScope: "account",
    freeModelsSummary:
      "Evaluation / Build prepaid credits required; no permanent unlimited free API tier.",
    accountLimitSummary:
      "Organization-level RPM, ITPM, and OTPM token bucket with Retry-After headers on HTTP 429.",
    envVarHints: ["ANTHROPIC_API_KEY", "CLAUDE_API_KEY"],
  },
  {
    id: "cerebras",
    displayName: "Cerebras",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.cerebras.ai/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://inference-docs.cerebras.ai",
    apiKeyDocsUrl: "https://cloud.cerebras.ai",
    quotaScope: "account",
    freeModelsSummary:
      "Fast open models (llama3.1-8b, gpt-oss-120b, qwen) with promotional free trial / developer tier.",
    accountLimitSummary:
      "Trial/developer tier caps (~5 RPM, 30K–50K TPM, or daily developer token allotments per account).",
    envVarHints: ["CEREBRAS_API_KEY"],
  },
  {
    id: "cohere",
    displayName: "Cohere",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.cohere.com/compatibility/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://docs.cohere.com",
    apiKeyDocsUrl: "https://dashboard.cohere.com/api-keys",
    quotaScope: "account",
    freeModelsSummary: "Trial API key for Command models (non-commercial evaluation).",
    accountLimitSummary:
      "Trial keys capped at 20 RPM and 1,000 API calls per month across all endpoints.",
    envVarHints: ["COHERE_API_KEY"],
  },
  {
    id: "deepseek",
    displayName: "DeepSeek",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    supportsCustomBaseUrl: false,
    requiresKey: true,
    documentationUrl: "https://api-docs.deepseek.com",
    apiKeyDocsUrl: "https://platform.deepseek.com/api_keys",
    quotaScope: "account",
    freeModelsSummary: "No permanent free API tier; requires topped-up credit balance.",
    accountLimitSummary:
      "Account-level concurrency limits rather than fixed RPM/TPM (returns HTTP 429 when saturated).",
    envVarHints: ["DEEPSEEK_API_KEY"],
  },
  {
    id: "ollama",
    displayName: "Ollama (Local)",
    kind: "openai-compatible",
    defaultBaseUrl: "http://localhost:11434/v1",
    supportsCustomBaseUrl: true,
    requiresKey: false,
    documentationUrl: "https://ollama.com",
    apiKeyDocsUrl: "https://ollama.com/download",
    quotaScope: "local",
    freeModelsSummary:
      "Runs local open-weight models (llama3.2, qwen2.5, deepseek-r1) on your own hardware.",
    accountLimitSummary:
      "No cloud rate limits locally (bound only by GPU/RAM). Requires OLLAMA_ORIGINS for browser access.",
    envVarHints: ["OLLAMA_API_KEY"],
  },
];

export function getProviderMetadata(providerId: string): ProviderMetadata | undefined {
  return PROVIDER_REGISTRY.find((p) => p.id === providerId);
}
