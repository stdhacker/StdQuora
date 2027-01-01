import React, { useState } from "react";
import { APP_CONFIG } from "@std-quora/shared";
import { WEBSITE_FEATURES, WEBSITE_LINKS, WEBSITE_PROVIDERS } from "../data/content.ts";
import {
  formatFileSize,
  formatReleaseDate,
  type GitHubReleaseAsset,
  type ReleasesFetchResult,
} from "../lib/githubReleases.ts";
import { AndroidIcon } from "../components/Icons.tsx";
import { DownloadIcon, ExternalLinkIcon, RefreshCwIconFallback } from "./helpers.tsx";

export function FeaturesPage({ onDownload }: { onDownload: () => void }): React.ReactElement {
  const [filter, setFilter] = useState<"all" | "available" | "planned">("all");
  const visible = WEBSITE_FEATURES.filter((f) => filter === "all" || f.status === filter);

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 md:py-16 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium uppercase tracking-wider text-emerald-500">
            Feature Matrix
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            STD QUORA Features &amp; Scope
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Verified capabilities shipped in v{APP_CONFIG.version} alongside planned future work.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["all", "available", "planned"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                filter === tab
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-500"
                  : "border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-200"
              }`}
            >
              {tab === "all" ? "All" : tab === "available" ? "Available now" : "Planned"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map((feat) => (
          <article
            key={feat.title}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-cyan-500">{feat.category}</span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                  feat.status === "available"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                    : "border-slate-300 dark:border-slate-700 text-slate-500"
                }`}
              >
                {feat.status === "available" ? "Available now" : "Planned"}
              </span>
            </div>
            <h2 className="text-sm font-semibold">{feat.title}</h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {feat.description}
            </p>
          </article>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d131f] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">Ready to try STD QUORA Portable on Windows?</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Direct .exe download from verified GitHub Releases.
          </p>
        </div>
        <button
          type="button"
          onClick={onDownload}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-slate-950 shrink-0"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download for Windows</span>
        </button>
      </div>
    </section>
  );
}

export function ProvidersPage(): React.ReactElement {
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 md:py-16 space-y-8">
      <div className="space-y-2 max-w-3xl">
        <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
          Supported Providers ({WEBSITE_PROVIDERS.length})
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
          AI Providers &amp; Quota Scope
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Every provider below is registered in STD QUORA&apos;s adapter layer. You connect your own
          API credentials or local endpoints—{APP_CONFIG.name} does not offer shared credits or
          bypass provider rate limits.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {WEBSITE_PROVIDERS.map((p) => (
          <article
            key={p.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">{p.name}</h2>
                <div className="text-[11px] text-slate-500">{p.protocol}</div>
              </div>
              <span className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] text-slate-500 shrink-0">
                Scope: {p.quotaScope}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {p.summary}
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
              {p.limitsNote}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
              <a
                href={p.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-cyan-500 hover:underline"
              >
                <span>Official docs</span>
                <ExternalLinkIcon className="h-3 w-3" />
              </a>
              <a
                href={p.keysUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-200"
              >
                <span>{p.requiresKey ? "Manage API keys" : "Setup guide"}</span>
                <ExternalLinkIcon className="h-3 w-3" />
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function renderInlineMarkdown(line: string): React.ReactNode {
  const parts = line.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("https://") || part.startsWith("http://")) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-500 hover:underline break-all"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function ReleaseBody({ body }: { body: string }): React.ReactElement {
  const seen = new Set<string>();
  const cleanLines: Array<{ kind: "heading" | "bullet" | "text"; text: string }> = [];

  for (const rawLine of body.split(/\r?\n/)) {
    const trimmed = rawLine.replace(/^\s*>\s*/, "").trim();
    if (!trimmed || /^#{1,6}$/.test(trimmed)) continue;

    if (seen.has(trimmed)) continue;
    seen.add(trimmed);

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch?.[1]) {
      cleanLines.push({ kind: "heading", text: headingMatch[1].trim() });
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch?.[1]) {
      cleanLines.push({ kind: "bullet", text: bulletMatch[1].trim() });
      continue;
    }

    cleanLines.push({ kind: "text", text: trimmed });
  }

  if (cleanLines.length === 0) {
    return (
      <p className="text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800/80 pt-3">
        Published Windows Portable, Setup installer, and Android APK release artifacts.
      </p>
    );
  }

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800/80 pt-3">
      {cleanLines.map((item, idx) =>
        item.kind === "heading" ? (
          <h3 key={idx} className="pt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
            {renderInlineMarkdown(item.text)}
          </h3>
        ) : item.kind === "bullet" ? (
          <div key={idx} className="flex items-start gap-2 pl-1">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500/80" />
            <span>{renderInlineMarkdown(item.text)}</span>
          </div>
        ) : (
          <p key={idx}>{renderInlineMarkdown(item.text)}</p>
        ),
      )}
    </div>
  );
}

export function ChangelogPage({
  releaseState,
  loading,
  onRetry,
  onDownloadAsset,
}: {
  releaseState: ReleasesFetchResult;
  loading: boolean;
  onRetry: () => void;
  onDownloadAsset: (asset: GitHubReleaseAsset | null) => void;
}): React.ReactElement {
  return (
    <section className="mx-auto max-w-4xl px-4 sm:px-6 py-12 md:py-16 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="text-xs font-medium uppercase tracking-wider text-emerald-500">
            GitHub Releases
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Changelog &amp; Releases
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Release history fetched directly from{" "}
            <a
              href={WEBSITE_LINKS.releases}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-500 hover:underline"
            >
              github.com/{APP_CONFIG.githubRepo}/releases
            </a>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={onRetry}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium hover:border-cyan-500/40 disabled:opacity-50"
        >
          <RefreshCwIconFallback className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Refreshing..." : "Refresh releases"}</span>
        </button>
      </div>

      {releaseState.error ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-600 dark:text-amber-300 space-y-2">
          <p>{releaseState.error}</p>
          <a
            href={WEBSITE_LINKS.releases}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium underline"
          >
            Open GitHub Releases directly
            <ExternalLinkIcon className="h-3 w-3" />
          </a>
        </div>
      ) : null}

      {loading && releaseState.releases.length === 0 ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {releaseState.releases.map((rel, idx) => (
            <article
              key={rel.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{rel.tagName}</h2>
                    {idx === 0 ? (
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                        Latest
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-500">
                    Released {formatReleaseDate(rel.publishedAt)}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {rel.portableExe ? (
                    <button
                      type="button"
                      onClick={() => onDownloadAsset(rel.portableExe)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950"
                    >
                      <DownloadIcon className="h-3.5 w-3.5" />
                      <span>Portable ({formatFileSize(rel.portableExe.size)})</span>
                    </button>
                  ) : null}
                  {rel.setupExe ? (
                    <button
                      type="button"
                      onClick={() => onDownloadAsset(rel.setupExe)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium hover:border-cyan-500/40"
                    >
                      <span>Setup ({formatFileSize(rel.setupExe.size)})</span>
                    </button>
                  ) : null}
                  {rel.androidApk ? (
                    <button
                      type="button"
                      onClick={() => onDownloadAsset(rel.androidApk)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium hover:border-emerald-500/40"
                    >
                      <AndroidIcon className="h-3.5 w-3.5 text-emerald-500" />
                      <span>APK ({formatFileSize(rel.androidApk.size)})</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {rel.body ? (
                <ReleaseBody body={rel.body} />
              ) : (
                <p className="text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                  Published Windows Portable, Setup installer, and Android APK release artifacts.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                <span>
                  {rel.assets.length} asset{rel.assets.length === 1 ? "" : "s"}
                  {rel.hasIntegrityManifest ? " · Includes latest.yml SHA-512 manifest" : ""}
                </span>
                <a
                  href={rel.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-500 hover:underline"
                >
                  <span>Inspect release on GitHub</span>
                  <ExternalLinkIcon className="h-3 w-3" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function PrivacyPage(): React.ReactElement {
  return (
    <section className="mx-auto max-w-3xl px-4 sm:px-6 py-12 md:py-16 space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
      <div className="space-y-1">
        <div className="text-xs font-medium uppercase tracking-wider text-emerald-500">
          Privacy Policy
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">
          STD QUORA Privacy Policy
        </h1>
        <p className="text-xs text-slate-500">
          Applies to STD QUORA Desktop &amp; Official Website
        </p>
      </div>

      <div className="space-y-4 text-xs sm:text-sm">
        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          1. Local-First Desktop Storage
        </h2>
        <p>
          STD QUORA stores your conversations, project workspaces, local memories, usage events, and
          preferences on your own Windows device inside SQLite (<code>STD QUORA Data\</code> in
          Portable mode or <code>%APPDATA%\STD QUORA\</code> when installed). API credentials are
          encrypted using Electron <code>safeStorage</code> (Windows DPAPI).
        </p>

        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          2. No Central STD QUORA Telemetry Server
        </h2>
        <p>
          Neither the desktop application nor this official website collects analytics cookies, ad
          trackers, user accounts, or copies of your prompts. Diagnostic logs stay locally in your{" "}
          <code>logs\</code> folder with secret-pattern redaction applied.
        </p>

        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          3. External Provider Transmissions
        </h2>
        <p>
          When you send a prompt to a cloud provider (such as Google Gemini, Groq, OpenRouter,
          Mistral, Anthropic, OpenAI, DeepSeek, Cerebras, or Cohere), your message text, active
          memory context (if enabled), and any staged attachments are sent over HTTPS directly to
          that provider&apos;s API using the API key you configured. Review your chosen
          provider&apos;s privacy policy to understand how they retain or process API requests. For
          local-only inference without external network calls, connect Ollama on your own machine.
        </p>

        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          4. GitHub API Requests (Website &amp; Update Checks)
        </h2>
        <p>
          Checking for updates in the app or downloading the latest Portable EXE on this website
          queries GitHub&apos;s public Releases API (<code>api.github.com</code>) under
          GitHub&apos;s standard network privacy terms.
        </p>
      </div>
    </section>
  );
}

export function TermsPage(): React.ReactElement {
  return (
    <section className="mx-auto max-w-3xl px-4 sm:px-6 py-12 md:py-16 space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
      <div className="space-y-1">
        <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
          Terms of Use
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">
          STD QUORA Terms of Use
        </h1>
      </div>

      <div className="space-y-4 text-xs sm:text-sm">
        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          1. Software Provided As-Is
        </h2>
        <p>
          STD QUORA is distributed as open-source desktop software &quot;as is&quot;, without
          warranties of uptime, model accuracy, or fitness for a particular purpose.
        </p>

        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          2. Third-Party Provider Accounts &amp; Quotas
        </h2>
        <p>
          STD QUORA operates under a Bring Your Own Key (BYOK) model. You are solely responsible for
          API keys, usage charges, quota compliance, and acceptable-use rules set by third-party AI
          providers you connect.
        </p>

        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          3. Backups &amp; Data Responsibility
        </h2>
        <p>
          Because STD QUORA stores conversations and encrypted credentials locally on your device,
          you are responsible for maintaining backups (via the built-in Backup &amp; Restore or
          Export features) and safeguarding any backup decryption passwords you set.
        </p>
      </div>
    </section>
  );
}
