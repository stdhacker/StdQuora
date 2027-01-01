import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CodeBlockProps {
  language?: string;
  code: string;
}

export function CodeBlock({ language, code }: CodeBlockProps): React.ReactElement {
  const [copied, setCopied] = useState(false);

  const handleCopy = (): void => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-3 max-w-full min-w-0 overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-950 text-slate-100 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-800/90 bg-slate-900/70 px-3.5 py-1.5 text-[11px] text-slate-400">
        <span className="font-mono tracking-tight">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors"
          aria-label="Copy code block"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="max-w-full overflow-x-auto p-3.5 text-[13px] leading-relaxed font-mono text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded-md bg-slate-200/75 dark:bg-slate-800/90 px-1.5 py-0.5 font-mono text-[0.86em] text-slate-900 dark:text-cyan-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-slate-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length >= 3) {
      return (
        <em key={idx} className="italic text-slate-800 dark:text-slate-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && /^\|[\s:|-]+\|?$/.test(trimmed);
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function renderMarkdownBlocks(blockText: string, keyPrefix: string): React.ReactNode[] {
  const lines = blockText.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      const content = headingMatch[2]!;
      const cls =
        level === 1
          ? "text-base font-semibold tracking-tight text-slate-950 dark:text-slate-50 pt-2"
          : level === 2
            ? "text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 pt-1.5"
            : "text-sm font-medium text-slate-900 dark:text-slate-100 pt-1";
      nodes.push(
        <div key={`${keyPrefix}-h-${i}`} className={cls}>
          {renderInlineFormatting(content)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Markdown Table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1] ?? "")
    ) {
      const headers = splitTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        rows.push(splitTableCells(lines[i]!));
        i += 1;
      }
      nodes.push(
        <div
          key={`${keyPrefix}-tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/80 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-medium">
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                      {renderInlineFormatting(row[cIdx] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("> ")) {
        quoteLines.push((lines[i] ?? "").trim().slice(2));
        i += 1;
      }
      nodes.push(
        <blockquote
          key={`${keyPrefix}-bq-${i}`}
          className="border-l-2 border-cyan-500/60 pl-3.5 py-0.5 text-slate-600 dark:text-slate-300 italic"
        >
          {renderInlineFormatting(quoteLines.join(" "))}
        </blockquote>,
      );
      continue;
    }

    // Unordered List
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      nodes.push(
        <ul
          key={`${keyPrefix}-ul-${i}`}
          className="list-disc pl-5 space-y-1.5 text-slate-800 dark:text-slate-200"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered List
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      nodes.push(
        <ol
          key={`${keyPrefix}-ol-${i}`}
          className="list-decimal pl-5 space-y-1.5 text-slate-800 dark:text-slate-200"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Normal paragraph (consume consecutive non-special non-empty lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i] ?? "";
      const curTrim = cur.trim();
      if (
        !curTrim ||
        /^(#{1,3})\s+/.test(curTrim) ||
        /^[-*]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        curTrim.startsWith("> ") ||
        (curTrim.startsWith("|") &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1] ?? ""))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    nodes.push(
      <p key={`${keyPrefix}-p-${i}`} className="whitespace-pre-wrap break-words leading-[1.65]">
        {renderInlineFormatting(paraLines.join("\n"))}
      </p>,
    );
  }

  return nodes;
}

/**
 * Safe React-only Markdown formatter: renders fenced code blocks, headings, lists,
 * tables, blockquotes, bold/italic, and inline code without evaluating HTML.
 */
export function SafeMessageContent({ text }: { text: string }): React.ReactElement {
  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3 text-[14.5px] leading-[1.65] text-slate-800 dark:text-slate-200">
      {segments.map((segment, index) => {
        if (segment.startsWith("```") && segment.endsWith("```")) {
          const inner = segment.slice(3, -3);
          const firstBreak = inner.indexOf("\n");
          const language = firstBreak > -1 ? inner.slice(0, firstBreak).trim() : "";
          const code = firstBreak > -1 ? inner.slice(firstBreak + 1) : inner;
          return <CodeBlock key={index} language={language} code={code} />;
        }

        return (
          <React.Fragment key={index}>
            {renderMarkdownBlocks(segment, `seg-${index}`)}
          </React.Fragment>
        );
      })}
    </div>
  );
}
