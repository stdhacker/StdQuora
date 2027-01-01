import React, { useState } from "react";
import { APP_CONFIG } from "@std-quora/shared";
import { WEBSITE_LINKS } from "../data/content.ts";
import type { ClientPlatform } from "../lib/githubReleases.ts";
import {
  AndroidIcon,
  BrandLogo,
  CloseIcon,
  DownloadIcon,
  GitHubIcon,
  MenuIcon,
  MoonIcon,
  SunIcon,
  UserIcon,
} from "./Icons.tsx";

export type WebRoute =
  | "home"
  | "features"
  | "providers"
  | "docs"
  | "faq"
  | "changelog"
  | "privacy"
  | "terms"
  | "not-found";

const NAV_LINKS: Array<{ route: WebRoute; label: string }> = [
  { route: "home", label: "Home" },
  { route: "features", label: "Features" },
  { route: "providers", label: "Providers" },
  { route: "docs", label: "Documentation" },
  { route: "faq", label: "FAQ" },
  { route: "changelog", label: "Changelog" },
];

export function Navbar({
  route,
  platform,
  onNavigate,
  onDirectDownload,
  onOpenAboutDeveloper,
  darkTheme,
  onToggleTheme,
  downloadBusy,
}: {
  route: WebRoute;
  platform: ClientPlatform;
  onNavigate: (r: WebRoute) => void;
  onDirectDownload: () => void;
  onOpenAboutDeveloper: () => void;
  darkTheme: boolean;
  onToggleTheme: () => void;
  downloadBusy: boolean;
}): React.ReactElement {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (r: WebRoute): void => {
    onNavigate(r);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#070b12]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 h-14 sm:h-16">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            go("home");
          }}
          className="flex items-center gap-2.5 shrink-0"
        >
          <BrandLogo className="h-8 w-8" />
          <span className="text-sm font-semibold tracking-tight">{APP_CONFIG.name}</span>
        </a>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map((item) => {
            const active = route === item.route;
            return (
              <a
                key={item.route}
                href={item.route === "home" ? "#/" : `#/${item.route}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(item.route);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-slate-200/80 dark:bg-slate-800 text-slate-950 dark:text-slate-50"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/50"
                }`}
              >
                {item.label}
              </a>
            );
          })}
          <a
            href={WEBSITE_LINKS.repo}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            <span>GitHub</span>
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenAboutDeveloper}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d131f] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-cyan-500/40 transition-colors"
          >
            <UserIcon className="h-3.5 w-3.5 text-cyan-500" />
            <span>About Developer</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkTheme ? "Switch to light theme" : "Switch to dark theme"}
            title={darkTheme ? "Switch to light theme" : "Switch to dark theme"}
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            {darkTheme ? (
              <SunIcon className="h-4 w-4 text-emerald-400" />
            ) : (
              <MoonIcon className="h-4 w-4 text-cyan-600" />
            )}
          </button>

          <button
            type="button"
            disabled={downloadBusy}
            onClick={onDirectDownload}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors shadow-xs"
          >
            {platform === "android" ? (
              <AndroidIcon className="h-3.5 w-3.5" />
            ) : (
              <DownloadIcon className="h-3.5 w-3.5" />
            )}
            <span>
              {downloadBusy ? "Preparing..." : platform === "android" ? "Get APK" : "Download"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="lg:hidden rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300"
          >
            {mobileOpen ? <CloseIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#070b12] px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_LINKS.map((item) => (
              <a
                key={item.route}
                href={item.route === "home" ? "#/" : `#/${item.route}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(item.route);
                }}
                className={`rounded-xl px-3 py-2 text-xs font-medium ${
                  route === item.route
                    ? "bg-slate-200/80 dark:bg-slate-800 text-slate-950 dark:text-slate-50"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                }`}
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <a
              href={WEBSITE_LINKS.repo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              GitHub
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAboutDeveloper();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium"
            >
              <UserIcon className="h-3.5 w-3.5 text-cyan-500" />
              About Developer
            </button>
            <button
              type="button"
              disabled={downloadBusy}
              onClick={() => {
                setMobileOpen(false);
                onDirectDownload();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950"
            >
              {platform === "android" ? (
                <AndroidIcon className="h-3.5 w-3.5" />
              ) : (
                <DownloadIcon className="h-3.5 w-3.5" />
              )}
              {platform === "android" ? "Download Android APK" : "Download for Windows"}
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
