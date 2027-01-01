import React, { useState } from "react";
import { APP_CONFIG } from "@std-quora/shared";
import {
  HOW_IT_WORKS_STEPS,
  WEBSITE_FEATURES,
  WEBSITE_LINKS,
  WEBSITE_PROVIDERS,
  WEBSITE_SCREENSHOTS,
} from "../data/content.ts";
import { FAQ_ITEMS } from "../data/faq.ts";
import {
  detectClientPlatform,
  formatFileSize,
  formatReleaseDate,
  type ClientPlatform,
  type GitHubReleaseAsset,
  type ReleasesFetchResult,
} from "../lib/githubReleases.ts";
import {
  AndroidIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  ExternalLinkIcon,
  GitHubIcon,
  ShieldIcon,
  WindowsIcon,
} from "../components/Icons.tsx";
import type { WebRoute } from "../components/Navbar.tsx";

export function HomePage({
  platform,
  releaseState,
  loadingReleases,
  downloadError,
  onRetryReleases,
  onDownloadAsset,
  onNavigate,
}: {
  platform?: ClientPlatform;
  releaseState: ReleasesFetchResult;
  loadingReleases: boolean;
  downloadError: string | null;
  onRetryReleases: () => void;
  onDownloadAsset: (asset: GitHubReleaseAsset | null, preferredTarget?: ClientPlatform) => void;
  onNavigate: (r: WebRoute) => void;
}): React.ReactElement {
  const [activeShotIdx, setActiveShotIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const clientPlatform = platform ?? detectClientPlatform();
  const isAndroid = clientPlatform === "android";

  const activeShot = WEBSITE_SCREENSHOTS[activeShotIdx] ?? WEBSITE_SCREENSHOTS[0]!;
  const latest = releaseState.latest;
  const portableAsset = latest?.portableExe ?? null;
  const setupAsset = latest?.setupExe ?? null;
  const androidAsset = latest?.androidApk ?? null;
  const primaryAsset = isAndroid ? androidAsset : portableAsset;

  const availableFeatures = WEBSITE_FEATURES.filter((f) => f.status === "available");
  const plannedFeatures = WEBSITE_FEATURES.filter((f) => f.status === "planned");

  const scrollToFeatures = (): void => {
    document.getElementById("features-overview")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="hero-grid border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 pb-10 sm:pt-16 sm:pb-20 md:pt-20 md:pb-24 space-y-8 sm:space-y-12">
          <div className="max-w-3xl space-y-4 sm:space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0d131f] px-3 py-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>
                {isAndroid
                  ? `Android APK ${latest ? `· ${latest.tagName}` : `· v${APP_CONFIG.version}`} · Direct Signed Build`
                  : `Windows Desktop ${latest ? `· ${latest.tagName}` : `· v${APP_CONFIG.version}`} · Local SQLite & DPAPI Vault`}
              </span>
            </div>

            <h1 className="text-[1.75rem] sm:text-5xl font-semibold tracking-tight leading-[1.15] sm:leading-[1.12] text-slate-950 dark:text-slate-50">
              One Workspace. Multiple AI Providers. Your Control.
            </h1>

            <p className="text-sm sm:text-lg leading-relaxed text-slate-600 dark:text-slate-400">
              {isAndroid
                ? `${APP_CONFIG.name} unifies your own AI API accounts on Android & Windows. Connect keys once, pick models, and keep history locally.`
                : `${APP_CONFIG.name} brings multiple AI providers into one powerful desktop workspace. Connect your own API accounts, choose models, manage usage, and work with AI through a unified local-first experience.`}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => onDownloadAsset(primaryAsset, clientPlatform)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors shadow-sm"
              >
                {isAndroid ? (
                  <AndroidIcon className="h-4 w-4" />
                ) : (
                  <WindowsIcon className="h-4 w-4" />
                )}
                <span>{isAndroid ? "Download for Android" : "Download for Windows"}</span>
              </button>

              <button
                type="button"
                onClick={scrollToFeatures}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] px-4 sm:px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-cyan-500/40 transition-colors"
              >
                <span>Explore Features</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              {isAndroid ? (
                <>
                  <span>
                    {androidAsset
                      ? `Signed APK (${latest?.tagName} · ${formatFileSize(androidAsset.size)})`
                      : loadingReleases
                        ? "Checking latest Android APK..."
                        : "Signed Android .apk via GitHub Releases"}
                  </span>
                  <span>·</span>
                  <span>Android 8.0+</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => onDownloadAsset(portableAsset, "windows")}
                    className="hover:text-cyan-400 underline underline-offset-4"
                  >
                    Windows (.exe)
                  </button>
                </>
              ) : (
                <>
                  <span>
                    {portableAsset
                      ? `Direct Portable EXE (${latest?.tagName} · ${formatFileSize(portableAsset.size)})`
                      : loadingReleases
                        ? "Checking latest Windows Portable release..."
                        : "Direct Windows Portable .exe via GitHub Releases"}
                  </span>
                  <span>·</span>
                  <span>Windows 10 / 11 (x64)</span>
                  {androidAsset ? (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => onDownloadAsset(androidAsset, "android")}
                        className="hover:text-cyan-400 underline underline-offset-4"
                      >
                        Android APK ({formatFileSize(androidAsset.size)})
                      </button>
                    </>
                  ) : null}
                </>
              )}
              <span>·</span>
              <a
                href={WEBSITE_LINKS.releases}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-cyan-400 underline underline-offset-4"
              >
                View all releases
              </a>
            </div>

            {downloadError ? (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{downloadError}</span>
                <button
                  type="button"
                  onClick={onRetryReleases}
                  className="rounded-lg bg-amber-500/20 px-2.5 py-1 font-medium hover:bg-amber-500/30"
                >
                  Retry release check
                </button>
              </div>
            ) : null}
          </div>

          {/* Authentic Hero Desktop Preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-2 sm:p-3 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setActiveShotIdx(0);
                setLightboxOpen(true);
              }}
              className="block w-full text-left group relative overflow-hidden rounded-xl"
              aria-label="Inspect full-size chat workspace screenshot"
            >
              <img
                src={WEBSITE_SCREENSHOTS[0]!.src}
                alt={WEBSITE_SCREENSHOTS[0]!.alt}
                className="w-full h-auto rounded-xl border border-slate-200/70 dark:border-slate-800/70"
              />
              <span className="absolute bottom-3 right-3 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-medium text-slate-100 opacity-0 group-hover:opacity-100 transition-opacity">
                Click to inspect
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Authentic Product Screenshots Gallery */}
      <section className="py-10 sm:py-16 md:py-20 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
                Product Preview
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Designed for daily multi-provider work
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Unedited captures from the running {APP_CONFIG.name} v{APP_CONFIG.version} Windows
                application.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {WEBSITE_SCREENSHOTS.map((shot, idx) => (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => setActiveShotIdx(idx)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
                    activeShotIdx === idx
                      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-500"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {idx + 1}. {shot.title.split(",")[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] overflow-hidden">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="block w-full cursor-zoom-in"
              aria-label={`Zoom ${activeShot.title}`}
            >
              <img
                src={activeShot.src}
                alt={activeShot.alt}
                loading="lazy"
                className="w-full h-auto border-b border-slate-200/70 dark:border-slate-800/70"
              />
            </button>
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">{activeShot.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {activeShot.caption}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium hover:border-cyan-500/40"
              >
                Full view
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Verified Key Features */}
      <section
        id="features-overview"
        className="py-10 sm:py-16 md:py-20 border-b border-slate-200/70 dark:border-slate-800/70"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6 sm:space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-medium uppercase tracking-wider text-emerald-500">
                Verified Capabilities
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Everything built into STD QUORA today
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Features shipped in {APP_CONFIG.name} v{APP_CONFIG.version} are labeled Available
                now. Future items stay separated under Planned.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("features")}
              className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-medium hover:border-cyan-500/40"
            >
              All features
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {availableFeatures.slice(0, 9).map((feat, idx) => (
              <article
                key={feat.title}
                className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-4 sm:p-5 space-y-2 ${
                  idx >= 4 ? "hidden sm:block" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-cyan-500">{feat.category}</span>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                    Available now
                  </span>
                </div>
                <h3 className="text-sm font-semibold">{feat.title}</h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {feat.description}
                </p>
              </article>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d131f] p-5 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Planned / Deferred Scope (Not Yet Included)
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {plannedFeatures.map((feat) => (
                <div key={feat.title} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">{feat.title}</span>
                    <span className="rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-500">
                      Planned
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{feat.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-10 sm:py-16 md:py-20 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6 sm:space-y-10">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
              Workflow
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              How STD QUORA works
            </h2>
          </div>

          <div className="grid md:grid-cols-5 gap-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-4 space-y-2"
              >
                <span className="font-mono text-xs font-semibold text-emerald-500">
                  {item.step}
                </span>
                <h3 className="text-sm font-semibold leading-snug">{item.title}</h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Supported Providers */}
      <section className="py-10 sm:py-16 md:py-20 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6 sm:space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
                Provider Catalogue
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Supported AI providers (Bring Your Own Key)
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You connect your own provider accounts or local servers. Provider pricing, quotas,
                and terms remain directly governed by each provider—{APP_CONFIG.name} does not
                supply free API credits.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("providers")}
              className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-medium hover:border-cyan-500/40"
            >
              Provider matrix
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {WEBSITE_PROVIDERS.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{p.name}</h3>
                    <span className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-500">
                      {p.quotaScope}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {p.summary}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <span className="text-slate-500">
                    {p.requiresKey ? "API Key" : "Local / URL"}
                  </span>
                  <a
                    href={p.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-500 hover:underline"
                  >
                    Docs
                    <ExternalLinkIcon className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy & Security */}
      <section className="py-10 sm:py-16 md:py-20 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6 sm:space-y-8">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-emerald-500">
              <ShieldIcon className="h-4 w-4" />
              <span>Privacy &amp; Security Architecture</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Clear separation between local storage and provider requests
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-6 space-y-3">
              <h3 className="text-sm font-semibold text-emerald-500">
                Stays local on your Windows PC
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckIcon className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>
                    Conversations, project workspaces, summaries, and usage events live in local
                    SQLite (<code className="text-[11px]">stdquora.sqlite</code>).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckIcon className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>
                    API keys are encrypted with Electron{" "}
                    <code className="text-[11px]">safeStorage</code> (Windows DPAPI) and masked
                    after saving.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckIcon className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>
                    Electron context isolation, sandboxed renderer, CSP headers, and zero STD QUORA
                    telemetry backend.
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-6 space-y-3">
              <h3 className="text-sm font-semibold text-cyan-500">
                Sent directly to external AI providers
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckIcon className="h-4 w-4 text-cyan-500 shrink-0" />
                  <span>
                    When you send a message, your prompt, relevant context (when Memory is enabled),
                    and staged files/images are sent over HTTPS directly to the provider you chose.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckIcon className="h-4 w-4 text-cyan-500 shrink-0" />
                  <span>
                    Each provider processes requests under your account and its own privacy terms;
                    use local Ollama if prompts must never leave your machine.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckIcon className="h-4 w-4 text-cyan-500 shrink-0" />
                  <span>
                    Read full details in our{" "}
                    <button
                      type="button"
                      onClick={() => onNavigate("privacy")}
                      className="text-cyan-500 hover:underline font-medium"
                    >
                      Privacy Policy
                    </button>
                    .
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Prominent Direct Platform Download Section */}
      <section
        id="download-section"
        className="py-12 sm:py-16 md:py-24 border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-[#0a101b]"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 text-center space-y-5 sm:space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-500">
            <span>
              {isAndroid
                ? "Android 8.0+ · Signed APK Release"
                : "Windows 10 & 11 (x64) · Direct Portable Binary"}
            </span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
            {isAndroid ? "Download STD QUORA for Android" : "Download STD QUORA for Windows"}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            {isAndroid
              ? "Downloads the official signed Android APK directly from the latest GitHub Release."
              : "Downloads the official Windows Portable .exe directly from the latest verified GitHub Release—keeps all workspace data beside the executable in STD QUORA Data\\."}
          </p>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-5 sm:p-8 space-y-4 sm:space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onDownloadAsset(primaryAsset, clientPlatform)}
                className="inline-flex items-center gap-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 py-3.5 text-sm font-semibold text-slate-950 transition-colors"
              >
                {isAndroid ? (
                  <AndroidIcon className="h-4 w-4" />
                ) : (
                  <DownloadIcon className="h-4 w-4" />
                )}
                <span>{isAndroid ? "Download for Android" : "Download for Windows"}</span>
              </button>

              {isAndroid ? (
                portableAsset ? (
                  <button
                    type="button"
                    onClick={() => onDownloadAsset(portableAsset, "windows")}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111927] px-4 py-3 text-xs sm:text-sm font-medium hover:border-cyan-500/40 transition-colors"
                  >
                    <WindowsIcon className="h-3.5 w-3.5" />
                    <span>Windows Portable ({formatFileSize(portableAsset.size)})</span>
                  </button>
                ) : null
              ) : (
                <>
                  {setupAsset ? (
                    <button
                      type="button"
                      onClick={() => onDownloadAsset(setupAsset, "windows")}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111927] px-5 py-3.5 text-sm font-medium hover:border-cyan-500/40 transition-colors"
                    >
                      <span>Windows Setup Installer ({formatFileSize(setupAsset.size)})</span>
                    </button>
                  ) : null}
                  {androidAsset ? (
                    <button
                      type="button"
                      onClick={() => onDownloadAsset(androidAsset, "android")}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111927] px-4 py-3.5 text-sm font-medium hover:border-cyan-500/40 transition-colors"
                    >
                      <AndroidIcon className="h-4 w-4 text-emerald-500" />
                      <span>Android APK ({formatFileSize(androidAsset.size)})</span>
                    </button>
                  ) : null}
                </>
              )}
            </div>

            {latest ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <div>
                  Version <strong>{latest.version}</strong> · Published{" "}
                  {formatReleaseDate(latest.publishedAt)}
                  {primaryAsset
                    ? ` · ${primaryAsset.name} (${formatFileSize(primaryAsset.size)})`
                    : ""}
                </div>
                {latest.hasIntegrityManifest && !isAndroid ? (
                  <div className="text-[11px] text-emerald-500">
                    SHA-512 release integrity manifest (latest.yml) included for in-app updates
                  </div>
                ) : null}
              </div>
            ) : loadingReleases ? (
              <p className="text-xs text-slate-500">
                {isAndroid
                  ? "Resolving latest signed Android APK..."
                  : "Resolving latest Windows Portable executable..."}
              </p>
            ) : (
              <p className="text-xs text-amber-500">
                Could not retrieve latest release metadata automatically. Use retry or check all
                releases below.
              </p>
            )}

            {downloadError ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-600 dark:text-amber-300">
                {downloadError}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <a
                href={WEBSITE_LINKS.releases}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
              >
                <span>View all releases</span>
                <ExternalLinkIcon className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate("changelog")}
                className="text-slate-600 dark:text-slate-400 hover:text-cyan-400"
              >
                Release changelog
              </button>
              <button
                type="button"
                onClick={() => onNavigate("docs")}
                className="text-slate-600 dark:text-slate-400 hover:text-cyan-400"
              >
                First-launch guide
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick FAQ & Community Support */}
      <section className="py-10 sm:py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid lg:grid-cols-3 gap-10">
          <div className="space-y-4">
            <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
              FAQ &amp; Support
            </div>
            <h2 className="text-2xl font-semibold tracking-tight">Common questions</h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Transparent answers about API keys, local SQLite persistence, offline usage, and
              updates.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("faq")}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium hover:border-cyan-500/40"
              >
                Browse all {FAQ_ITEMS.length} FAQs
              </button>
              <a
                href={WEBSITE_LINKS.newIssue}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium hover:border-cyan-500/40"
              >
                <GitHubIcon className="h-3.5 w-3.5" />
                <span>Report a bug</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5">
            {FAQ_ITEMS.slice(0, 5).map((item) => {
              const open = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f]"
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaqId(open ? null : item.id)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left text-xs font-semibold"
                  >
                    <span>{item.question}</span>
                    <ChevronDownIcon
                      className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {open ? (
                    <div className="px-4 pb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.answer}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Lightbox Zoom */}
      {lightboxOpen ? (
        <div
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={activeShot.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-6xl w-full space-y-3 rounded-2xl border border-slate-800 bg-[#0d131f] p-3"
          >
            <div className="flex items-center justify-between px-2">
              <span className="text-xs font-medium text-slate-200">{activeShot.title}</span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close preview"
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <img src={activeShot.src} alt={activeShot.alt} className="w-full h-auto rounded-xl" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
