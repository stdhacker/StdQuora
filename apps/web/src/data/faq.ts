export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "what-is",
    category: "General",
    question: "What is STD QUORA?",
    answer:
      "STD QUORA is a Windows desktop workspace (with an Electron UI backed by local SQLite storage and DPAPI safeStorage) that lets you connect multiple AI providers, switch models mid-conversation, compare replies in Arena Mode, and keep your chat history and project memory locally.",
  },
  {
    id: "is-free",
    category: "General",
    question: "Is STD QUORA free?",
    answer:
      "Yes. STD QUORA is open-source desktop software you can download and use for free. However, using cloud AI models requires your own API accounts and follows each provider's free tier or paid billing.",
  },
  {
    id: "need-api-key",
    category: "Accounts & Keys",
    question: "Do I need my own API key?",
    answer:
      "Yes for cloud providers (Google Gemini, Groq, OpenRouter, Mistral, Anthropic, OpenAI, DeepSeek, Cerebras, Cohere). STD QUORA is strictly BYOK (Bring Your Own Key) and does not supply shared cloud keys. For completely key-free offline AI, you can connect a local Ollama server.",
  },
  {
    id: "supported-providers",
    category: "Providers",
    question: "Which AI providers are supported?",
    answer:
      "Version 3.1.0 includes adapters for Google Gemini, Groq, OpenRouter, Mistral AI, Anthropic (Claude), OpenAI, DeepSeek, Cerebras, Cohere, FreeLLMAPI, and local Ollama.",
  },
  {
    id: "multiple-accounts",
    category: "Accounts & Keys",
    question: "Can I connect multiple accounts?",
    answer:
      "Yes. You can save 100+ independent connections—for example, separate Google identities or multiple Gemini projects—with distinct labels, health checks, priorities, and usage counters. STD QUORA tracks them independently rather than rotating keys to bypass provider limits.",
  },
  {
    id: "ai-credits",
    category: "Providers",
    question: "Does STD QUORA provide AI credits?",
    answer:
      "No. STD QUORA never provides free API credits or unlimited model access. Free-tier allowances and usage costs are governed solely by the provider account you connect.",
  },
  {
    id: "offline",
    category: "Usage & Storage",
    question: "Does it work offline?",
    answer:
      "Your conversations, search, exports, backups, Project Workspaces, and local SQLite memory work completely offline. Generating new replies works offline if you run a local model via Ollama; cloud providers require internet access.",
  },
  {
    id: "internet-required",
    category: "Usage & Storage",
    question: "Is an internet connection required for AI responses?",
    answer:
      "Yes for cloud providers such as Gemini, Groq, OpenRouter, Anthropic, and OpenAI. Only local endpoints (such as Ollama running on localhost:11434) generate AI responses without internet connectivity.",
  },
  {
    id: "chats-stored",
    category: "Privacy & Data",
    question: "Where are chats stored?",
    answer:
      "All conversations, messages, project memories, usage events, and snapshots are stored locally in a SQLite database (stdquora.sqlite). In Windows Portable mode, data lives beside the executable inside STD QUORA Data\\ (falling back to %APPDATA%\\STD QUORA if the folder is read-only).",
  },
  {
    id: "credentials-stored",
    category: "Privacy & Data",
    question: "Where are API credentials stored?",
    answer:
      "On Windows Desktop, API keys are encrypted using Electron safeStorage (backed by Windows DPAPI) before being saved to disk. Keys are masked after saving and are never placed in URLs, logs, or ordinary chat exports.",
  },
  {
    id: "key-shared",
    category: "Privacy & Data",
    question: "Is my API key shared with other users?",
    answer:
      "Never. There is no STD QUORA backend collecting your API keys. Requests go directly from your Windows computer to the official provider endpoint for the connection you configured.",
  },
  {
    id: "upload-conversations",
    category: "Privacy & Data",
    question: "Does STD QUORA upload my conversations?",
    answer:
      "STD QUORA does not upload your conversations to any STD QUORA server. When you send a prompt to a cloud provider, your prompt, relevant local context (if Memory is enabled), and any attached files for that turn are sent over HTTPS directly to that provider's API.",
  },
  {
    id: "export-chats",
    category: "Data Safety",
    question: "Can I export my conversations?",
    answer:
      "Yes. You can export the current conversation, selected conversations, or all chats as Markdown (.md), Plain Text (.txt), PDF (.pdf), JSON (.json), or HTML (.html), and separately create versioned application backups.",
  },
  {
    id: "update-app",
    category: "Updates",
    question: "How do I update the application?",
    answer:
      "Open Settings → App & Updates and click Check for updates. STD QUORA queries GitHub Releases, requires a matching latest.yml SHA-512 integrity manifest before downloading, verifies the checksum, and preserves your local data folder across versions.",
  },
  {
    id: "report-bug",
    category: "Support",
    question: "How do I report a bug?",
    answer:
      "Open GitHub Issues in the official repository (github.com/stdhacker/StdQuora/issues), include your STD QUORA version, Windows version, steps to reproduce, and non-sensitive diagnostic info from Settings → App & Updates.",
  },
  {
    id: "older-versions",
    category: "Updates",
    question: "How can I download older versions?",
    answer:
      'Open the Changelog page on this website or click "View all releases" below the Download button to access prior GitHub Release tags such as v3.0.0.',
  },
];
