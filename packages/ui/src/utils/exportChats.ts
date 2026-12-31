import type { Conversation, ModelInfo, NeutralMessage } from "@std-quora/shared";

export type ExportChatFormat = "md" | "txt" | "pdf" | "json" | "html";

export interface ExportChatOptions {
  format: ExportChatFormat;
  conversations: readonly Conversation[];
  messages: readonly NeutralMessage[];
  models: readonly ModelInfo[];
  includeTimestamps: boolean;
  includeModel: boolean;
  includeProvider: boolean;
  includeAttachments: boolean;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMessageText(
  msg: NeutralMessage,
  includeAttachments: boolean,
): { text: string; attachments: string[] } {
  const texts: string[] = [];
  const attachments: string[] = [];

  for (const part of msg.parts) {
    if (part.type === "text") {
      texts.push(part.text);
    } else if (part.type === "document") {
      if (includeAttachments) {
        attachments.push(`Document: ${part.title}${part.pageCount ? ` (${part.pageCount}p)` : ""}`);
      }
    } else if (part.type === "image") {
      if (includeAttachments) {
        attachments.push(`Image attachment (${part.mimeType})`);
      }
    }
  }
  return { text: texts.join("\n\n"), attachments };
}

function renderBasicMarkdownToHtml(md: string): string {
  const segments = md.split(/(```[\s\S]*?```)/g);
  return segments
    .map((seg) => {
      if (seg.startsWith("```") && seg.endsWith("```")) {
        const inner = seg.slice(3, -3);
        const br = inner.indexOf("\n");
        const lang = br > -1 ? inner.slice(0, br).trim() : "code";
        const code = br > -1 ? inner.slice(br + 1) : inner;
        return `<pre class="code"><code><span class="lang">${escapeHtml(lang)}</span>\n${escapeHtml(code)}</code></pre>`;
      }
      const lines = escapeHtml(seg).split("\n");
      return lines
        .map((line) => {
          const t = line.trim();
          if (!t) return "<br/>";
          if (t.startsWith("### ")) return `<h4>${t.slice(4)}</h4>`;
          if (t.startsWith("## ")) return `<h3>${t.slice(3)}</h3>`;
          if (t.startsWith("# ")) return `<h2>${t.slice(2)}</h2>`;
          if (t.startsWith("- ") || t.startsWith("* "))
            return `<div class="li">• ${t.slice(2)}</div>`;
          const formatted = t
            .replace(/`([^`]+)`/g, '<code class="inline">$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
          return `<p>${formatted}</p>`;
        })
        .join("\n");
    })
    .join("\n");
}

export function generateExportChatContent(opts: ExportChatOptions): string {
  const {
    format,
    conversations,
    messages,
    models,
    includeTimestamps,
    includeModel,
    includeProvider,
    includeAttachments,
  } = opts;

  const modelNameMap = new Map(models.map((m) => [m.id, m.displayName]));

  if (format === "json") {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "STD QUORA",
      conversations: conversations.map((conv) => ({
        conversationMetadata: {
          id: conv.id,
          title: conv.title,
          mode: conv.mode,
          createdAt: conv.createdAt,
          updatedAt: conv.updatedAt,
          pinned: conv.pinned,
        },
        messages: messages
          .filter((m) => m.conversationId === conv.id)
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
          .map((m) => {
            const formatted = formatMessageText(m, includeAttachments);
            return {
              messageId: m.id,
              conversationId: m.conversationId,
              role: m.role,
              content: formatted.text,
              ...(includeAttachments && formatted.attachments.length > 0
                ? { attachments: formatted.attachments }
                : {}),
              ...(includeTimestamps ? { timestamp: m.createdAt } : {}),
              ...(includeModel ? { model: m.modelId ?? null } : {}),
              ...(includeProvider ? { provider: m.providerId ?? null } : {}),
            };
          }),
      })),
    };
    return JSON.stringify(payload, null, 2);
  }

  if (format === "md") {
    return conversations
      .map((conv) => {
        const msgs = messages
          .filter((m) => m.conversationId === conv.id)
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

        const header = [
          `# ${conv.title}`,
          `- Mode: \`${conv.mode}\``,
          includeTimestamps ? `- Updated: ${conv.updatedAt}` : "",
          "",
        ]
          .filter(Boolean)
          .join("\n");

        const body = msgs
          .map((m) => {
            const meta: string[] = [m.role === "user" ? "You" : "Assistant"];
            if (includeModel && m.modelId) {
              meta.push(modelNameMap.get(m.modelId) ?? m.modelId);
            }
            if (includeProvider && m.providerId) {
              meta.push(m.providerId);
            }
            if (includeTimestamps) {
              meta.push(m.createdAt);
            }
            const { text, attachments } = formatMessageText(m, includeAttachments);
            const attBlock =
              attachments.length > 0 ? `\n\n> Attachments: ${attachments.join(", ")}` : "";
            return `### ${meta.join(" · ")}\n\n${text}${attBlock}`;
          })
          .join("\n\n---\n\n");

        return `${header}\n${body}`;
      })
      .join("\n\n========================================\n\n");
  }

  if (format === "txt") {
    return conversations
      .map((conv) => {
        const msgs = messages
          .filter((m) => m.conversationId === conv.id)
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

        const header = [
          "==================================================",
          `Chat: ${conv.title}`,
          `Mode: ${conv.mode}`,
          includeTimestamps ? `Updated: ${conv.updatedAt}` : "",
          "==================================================",
        ]
          .filter(Boolean)
          .join("\n");

        const body = msgs
          .map((m) => {
            const meta: string[] = [m.role === "user" ? "You" : "Assistant"];
            if (includeModel && m.modelId) {
              meta.push(modelNameMap.get(m.modelId) ?? m.modelId);
            }
            if (includeProvider && m.providerId) {
              meta.push(m.providerId);
            }
            const tsPrefix = includeTimestamps ? `[${m.createdAt}] ` : "";
            const { text, attachments } = formatMessageText(m, includeAttachments);
            const attLine = attachments.length > 0 ? `\n[${attachments.join(" | ")}]` : "";
            return `${tsPrefix}${meta.join(" · ")}:\n${text}${attLine}`;
          })
          .join("\n\n");

        return `${header}\n\n${body}`;
      })
      .join("\n\n\n");
  }

  // HTML and PDF share clean structured document layout
  const sections = conversations
    .map((conv) => {
      const msgs = messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

      const msgHtml = msgs
        .map((m) => {
          const isUser = m.role === "user";
          const meta: string[] = [isUser ? "You" : "Assistant"];
          if (includeModel && m.modelId) {
            meta.push(modelNameMap.get(m.modelId) ?? m.modelId);
          }
          if (includeProvider && m.providerId) {
            meta.push(m.providerId);
          }
          if (includeTimestamps) {
            meta.push(m.createdAt.replace("T", " ").slice(0, 19));
          }
          const { text, attachments } = formatMessageText(m, includeAttachments);
          const attHtml =
            attachments.length > 0
              ? `<div class="att">${escapeHtml(attachments.join(" · "))}</div>`
              : "";
          return `<div class="msg ${isUser ? "user" : "assistant"}">
            <div class="meta">${escapeHtml(meta.join(" · "))}</div>
            <div class="body">${renderBasicMarkdownToHtml(text)}</div>
            ${attHtml}
          </div>`;
        })
        .join("\n");

      return `<section class="conv">
        <h1>${escapeHtml(conv.title)}</h1>
        <p class="conv-sub">Mode: ${escapeHtml(conv.mode)}${includeTimestamps ? ` · Updated: ${escapeHtml(conv.updatedAt.slice(0, 19).replace("T", " "))}` : ""}</p>
        ${msgHtml}
      </section>`;
    })
    .join("<hr class='conv-sep'/>");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>STD QUORA Conversation Export</title>
<style>
  body { font-family: "Inter", "Segoe UI", system-ui, sans-serif; color: #0f172a; margin: 32px; line-height: 1.6; font-size: 13px; }
  h1 { font-size: 19px; font-weight: 600; margin: 0 0 4px 0; color: #020617; }
  h2, h3, h4 { margin: 12px 0 6px 0; color: #0f172a; }
  .conv-sub { font-size: 11px; color: #64748b; margin: 0 0 18px 0; }
  .msg { margin-bottom: 16px; padding: 12px 14px; border-radius: 10px; page-break-inside: avoid; }
  .msg.user { background: #f1f5f9; border: 1px solid #cbd5e1; }
  .msg.assistant { background: #ffffff; border: 1px solid #e2e8f0; }
  .meta { font-size: 11px; font-weight: 600; color: #475569; margin-bottom: 6px; }
  .body p { margin: 6px 0; }
  .li { margin: 3px 0 3px 12px; }
  pre.code { background: #0f172a; color: #e2e8f0; padding: 10px 12px; border-radius: 8px; overflow-x: auto; font-family: monospace; font-size: 11.5px; }
  pre.code .lang { color: #38bdf8; font-size: 10px; text-transform: uppercase; }
  code.inline { background: #e2e8f0; padding: 1px 4px; border-radius: 4px; font-family: monospace; font-size: 12px; }
  .att { margin-top: 8px; font-size: 11px; color: #0284c7; }
  .conv-sep { border: none; border-top: 1px solid #cbd5e1; margin: 28px 0; }
</style>
</head>
<body>
${sections}
</body>
</html>`;
}
