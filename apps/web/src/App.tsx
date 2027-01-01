import React, { useCallback, useEffect, useState } from "react";
import { APP_CONFIG } from "@std-quora/shared";
import { AboutDeveloperModal } from "./components/AboutDeveloperModal.tsx";
import { ArrowUpIcon, BrandLogo, UserIcon } from "./components/Icons.tsx";
import { Navbar, type WebRoute } from "./components/Navbar.tsx";
import { WEBSITE_LINKS } from "./data/content.ts";
import {
  detectClientPlatform,
  fetchGitHubReleases,
  triggerDirectReleaseDownload,
  type ClientPlatform,
  type GitHubReleaseAsset,
  type ReleasesFetchResult,
} from "./lib/githubReleases.ts";
import {
  ChangelogPage,
  FeaturesPage,
  PrivacyPage,
  ProvidersPage,
  TermsPage,
} from "./pages/CatalogPages.tsx";
import { DocsPage, FaqPage, NotFoundPage } from "./pages/DocsAndFaqPages.tsx";
import { HomePage } from "./pages/HomePage.tsx";

const ROUTE_TITLES: Record<WebRoute, string> = {
  home: `${APP_CONFIG.name} — Multi-Provider AI Desktop Workspace`,
  features: `Features — ${APP_CONFIG.name}`,
  providers: `Supported Providers — ${APP_CONFIG.name}`,
  docs: `Documentation — ${APP_CONFIG.name}`,
  faq: `FAQ — ${APP_CONFIG.name}`,
  changelog: `Changelog & Releases — ${APP_CONFIG.name}`,
  privacy: `Privacy Policy — ${APP_CONFIG.name}`,
  terms: `Terms of Use — ${APP_CONFIG.name}`,
  "not-found": `404 — ${APP_CONFIG.name}`,
};

function parseHashRoute(): WebRoute {
  const hash = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  if (!hash) return "home";
  const valid: WebRoute[] = [
    "features",
    "providers",
    "docs",
    "faq",
    "changelog",
    "privacy",
    "terms",
  ];
  return valid.includes(hash as WebRoute) ? (hash as WebRoute) : "not-found";
}

export function App(): React.ReactElement {
  const [route, setRoute] = useState<WebRoute>(() => parseHashRoute());
  const [platform] = useState<ClientPlatform>(() => detectClientPlatform());
  const [darkTheme, setDarkTheme] = useState<boolean>(() => {
    try {
      return localStorage.getItem("stdq.web.theme") !== "light";
    } catch {
      return true;
    }
  });
  const [aboutDevOpen, setAboutDevOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const [releaseState, setReleaseState] = useState<ReleasesFetchResult>({
    releases: [],
    latest: null,
    fromCache: false,
    error: null,
  });
  const [loadingReleases, setLoadingReleases] = useState(true);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadBusy, setDownloadBusy] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkTheme) root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("stdq.web.theme", darkTheme ? "dark" : "light");
    } catch {
      // Ignore storage failures cleanly
    }
  }, [darkTheme]);

  useEffect(() => {
    document.title = ROUTE_TITLES[route];
  }, [route]);

  useEffect(() => {
    const onHash = (): void => setRoute(parseHashRoute());
    const onScroll = (): void => setShowBackToTop(window.scrollY > 420);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setAboutDevOpen(false);
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const loadReleases = useCallback(async (force = false): Promise<ReleasesFetchResult> => {
    setLoadingReleases(true);
    const res = await fetchGitHubReleases(force);
    setReleaseState(res);
    setLoadingReleases(false);
    return res;
  }, []);

  useEffect(() => {
    void loadReleases(false);
  }, [loadReleases]);

  const navigate = useCallback((next: WebRoute) => {
    const targetHash = next === "home" ? "#/" : `#/${next}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleDownloadAsset = useCallback(
    async (explicitAsset: GitHubReleaseAsset | null, preferredTarget?: ClientPlatform) => {
      const targetPlatform = preferredTarget ?? platform;
      setDownloadError(null);
      if (explicitAsset) {
        const res = triggerDirectReleaseDownload(explicitAsset);
        if (!res.started && res.reason) setDownloadError(res.reason);
        return;
      }

      setDownloadBusy(true);
      try {
        const fresh = (
          targetPlatform === "android"
            ? releaseState.latest?.androidApk
            : releaseState.latest?.portableExe
        )
          ? releaseState
          : await loadReleases(true);
        const target =
          targetPlatform === "android"
            ? (fresh.latest?.androidApk ?? null)
            : (fresh.latest?.portableExe ?? null);
        if (!target) {
          setDownloadError(
            fresh.error ??
              (targetPlatform === "android"
                ? "Could not locate the Android APK asset in the latest GitHub release."
                : "Could not locate the Windows Portable .exe asset in the latest GitHub release."),
          );
          return;
        }
        const res = triggerDirectReleaseDownload(target);
        if (!res.started && res.reason) setDownloadError(res.reason);
      } finally {
        setDownloadBusy(false);
      }
    },
    [loadReleases, platform, releaseState],
  );

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-500 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-slate-950"
      >
        Skip to content
      </a>

      <Navbar
        route={route}
        platform={platform}
        onNavigate={navigate}
        onDirectDownload={() =>
          void handleDownloadAsset(
            platform === "android"
              ? (releaseState.latest?.androidApk ?? null)
              : (releaseState.latest?.portableExe ?? null),
            platform,
          )
        }
        onOpenAboutDeveloper={() => setAboutDevOpen(true)}
        darkTheme={darkTheme}
        onToggleTheme={() => setDarkTheme((d) => !d)}
        downloadBusy={downloadBusy}
      />

      <main id="main-content" className="flex-1">
        {route === "home" ? (
          <HomePage
            platform={platform}
            releaseState={releaseState}
            loadingReleases={loadingReleases}
            downloadError={downloadError}
            onRetryReleases={() => void loadReleases(true)}
            onDownloadAsset={(asset, target) => void handleDownloadAsset(asset, target)}
            onNavigate={navigate}
          />
        ) : route === "features" ? (
          <FeaturesPage
            onDownload={() =>
              void handleDownloadAsset(
                platform === "android"
                  ? (releaseState.latest?.androidApk ?? null)
                  : (releaseState.latest?.portableExe ?? null),
                platform,
              )
            }
          />
        ) : route === "providers" ? (
          <ProvidersPage />
        ) : route === "docs" ? (
          <DocsPage />
        ) : route === "faq" ? (
          <FaqPage />
        ) : route === "changelog" ? (
          <ChangelogPage
            releaseState={releaseState}
            loading={loadingReleases}
            onRetry={() => void loadReleases(true)}
            onDownloadAsset={(asset) => void handleDownloadAsset(asset)}
          />
        ) : route === "privacy" ? (
          <PrivacyPage />
        ) : route === "terms" ? (
          <TermsPage />
        ) : (
          <NotFoundPage onNavigate={navigate} />
        )}
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#070b12]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-2 gap-6 sm:gap-8 md:grid-cols-12 text-xs">
          <div className="col-span-2 md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-7 w-7" />
              <span className="text-sm font-semibold">{APP_CONFIG.name}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
              Local-first Windows desktop AI workspace for your own provider accounts, SQLite
              memory, usage intelligence, and side-by-side model comparison.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setAboutDevOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium hover:border-cyan-500/40 transition-colors"
              >
                <UserIcon className="h-3.5 w-3.5 text-cyan-500" />
                <span>About Developer</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-slate-200">Product</div>
            <ul className="space-y-1.5 text-slate-500 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => navigate("home")}
                  className="hover:text-cyan-400"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate("features")}
                  className="hover:text-cyan-400"
                >
                  Features
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate("providers")}
                  className="hover:text-cyan-400"
                >
                  Providers
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate("changelog")}
                  className="hover:text-cyan-400"
                >
                  Changelog
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-slate-200">Resources</div>
            <ul className="space-y-1.5 text-slate-500 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => navigate("docs")}
                  className="hover:text-cyan-400"
                >
                  Documentation
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate("faq")}
                  className="hover:text-cyan-400"
                >
                  FAQ
                </button>
              </li>
              <li>
                <a
                  href={WEBSITE_LINKS.repo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-cyan-400"
                >
                  GitHub
                </a>
              </li>
              <li>
                <a
                  href={WEBSITE_LINKS.releases}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-cyan-400"
                >
                  Releases
                </a>
              </li>
              <li>
                <a
                  href={WEBSITE_LINKS.issues}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-cyan-400"
                >
                  Report Issue
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-slate-200">Legal</div>
            <ul className="space-y-1.5 text-slate-500 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => navigate("privacy")}
                  className="hover:text-cyan-400"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate("terms")}
                  className="hover:text-cyan-400"
                >
                  Terms of Use
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-200/70 dark:border-slate-800/70 py-4 px-4 sm:px-6">
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              © {new Date().getFullYear()} {APP_CONFIG.name}. Developed by{" "}
              {APP_CONFIG.developer.name}.
            </span>
            <span>Windows Portable BYOK · Built for local data ownership</span>
          </div>
        </div>
      </footer>

      {showBackToTop ? (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-5 right-5 z-40 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d131f] p-2.5 text-slate-600 dark:text-slate-200 shadow-lg hover:border-cyan-500/40"
        >
          <ArrowUpIcon className="h-4 w-4" />
        </button>
      ) : null}

      <AboutDeveloperModal open={aboutDevOpen} onClose={() => setAboutDevOpen(false)} />
    </div>
  );
}
