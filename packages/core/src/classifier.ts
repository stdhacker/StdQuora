import type { ModelCapability, NeutralMessage } from "@std-quora/shared";

export type TaskCategory =
  | "image-generation"
  | "image-understanding"
  | "document-analysis"
  | "coding"
  | "reasoning"
  | "long-context"
  | "simple-qa";

export interface TaskClassification {
  category: TaskCategory;
  requiredCapabilities: ModelCapability[];
  estimatedTokens: number;
  reason: string;
}

const IMAGE_GEN_RE =
  /^\s*\/image\b|\b(generate|create|draw|make|render|design|paint|sketch|illustrate)\s+(me\s+)?(an?\s+|the\s+)?(\w+\s+){0,2}(image|picture|photo|photograph|illustration|logo|wallpaper|artwork|icon|poster|portrait)\b|\b(image|photo|picture|logo|poster|wallpaper)\s+(banao|bana\s*do|create|generate)\b/i;
const CODING_RE =
  /```|function\s+|const\s+|class\s+|import\s+|typescript|javascript|python|sql|debug|stack\s*trace|compile|refactor|bug/i;
const REASONING_RE =
  /\b(prove|theorem|derive|optimize|architecture|trade-?off|step[- ]by[- ]step|algorithm|math|equation|complexity|analyze)\b/i;

export function estimateHistoryTokens(messages: readonly NeutralMessage[]): number {
  let chars = 0;
  for (const msg of messages) {
    for (const part of msg.parts) {
      if (part.type === "text") chars += part.text.length;
      else if (part.type === "document") chars += part.extractedText.length;
      else chars += 850;
    }
  }
  return Math.max(1, Math.ceil(chars / 4));
}

export function classifyTask(messages: readonly NeutralMessage[]): TaskClassification {
  const estimatedTokens = estimateHistoryTokens(messages);

  const latestUserMsg = [...messages].reverse().find((m) => m.role === "user");
  const latestUserText =
    latestUserMsg?.parts
      .filter((p) => p.type === "text")
      .map((p) => p.text)
      .join("\n") ?? "";

  if (IMAGE_GEN_RE.test(latestUserText)) {
    return {
      category: "image-generation",
      requiredCapabilities: ["image-generation"],
      estimatedTokens,
      reason: "Detected image generation request.",
    };
  }

  const hasImages = messages.some((m) => m.parts.some((p) => p.type === "image"));
  const hasDocuments = messages.some((m) => m.parts.some((p) => p.type === "document"));

  if (hasImages) {
    return {
      category: "image-understanding",
      requiredCapabilities: ["vision"],
      estimatedTokens,
      reason: "Conversation includes image attachment(s); requires vision capability.",
    };
  }

  if (hasDocuments) {
    return {
      category: "document-analysis",
      requiredCapabilities: ["document"],
      estimatedTokens,
      reason: "Conversation includes attached document(s); requires document capability.",
    };
  }

  if (estimatedTokens > 16000) {
    return {
      category: "long-context",
      requiredCapabilities: ["text"],
      estimatedTokens,
      reason: `Conversation history (~${estimatedTokens.toLocaleString()} tokens) benefits from a long-context model.`,
    };
  }

  if (CODING_RE.test(latestUserText)) {
    return {
      category: "coding",
      requiredCapabilities: ["coding"],
      estimatedTokens,
      reason: "Detected code or debugging intent; preferring coding-capable model.",
    };
  }

  if (REASONING_RE.test(latestUserText) || latestUserText.length > 600) {
    return {
      category: "reasoning",
      requiredCapabilities: ["reasoning"],
      estimatedTokens,
      reason: "Detected complex analysis or reasoning prompt; preferring reasoning-capable model.",
    };
  }

  return {
    category: "simple-qa",
    requiredCapabilities: ["text"],
    estimatedTokens,
    reason: "Standard Q&A prompt; preferring fast, lightweight text model.",
  };
}
