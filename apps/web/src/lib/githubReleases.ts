import { APP_CONFIG } from "@std-quora/shared";

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  downloadCount: number;
  browserDownloadUrl: string;
}

export interface ParsedGitHubRelease {
  id: number;
  tagName: string;
  version: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  body: string;
  prerelease: boolean;
  portableExe: GitHubReleaseAsset | null;
  setupExe: GitHubReleaseAsset | null;
  androidApk: GitHubReleaseAsset | null;
  hasIntegrityManifest: boolean;
  assets: GitHubReleaseAsset[];
}

export interface ReleasesFetchResult {
  releases: ParsedGitHubRelease[];
  latest: ParsedGitHubRelease | null;
  fromCache: boolean;
  error: string | null;
}

interface RawAsset {
  name?: unknown;
  size?: unknown;
  download_count?: unknown;
  browser_download_url?: unknown;
}

interface RawRelease {
  id?: unknown;
  tag_name?: unknown;
  name?: unknown;
  published_at?: unknown;
  html_url?: unknown;
  body?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let memoryCache: { ts: number; releases: ParsedGitHubRelease[] } | null = null;

export type ClientPlatform = "android" | "windows";

/**
 * Detects whether the visitor is browsing from Android vs Windows/desktop so
 * the primary download CTA suggests the matching installer (.apk vs .exe).
 */
export function detectClientPlatform(): ClientPlatform {
  if (typeof navigator === "undefined") return "windows";
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const plat = uaData?.platform ?? "";
  const ua = navigator.userAgent ?? "";
  if (/android/i.test(plat) || /android/i.test(ua)) return "android";
  return "windows";
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "Unknown size";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

export function formatReleaseDate(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso || "Unknown date";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(ts));
}

function isSafeGithubAssetUrl(url: string): boolean {
  return (
    url.startsWith("https://github.com/") ||
    url.startsWith("https://objects.githubusercontent.com/") ||
    url.startsWith("https://release-assets.githubusercontent.com/")
  );
}

function parseRelease(raw: RawRelease): ParsedGitHubRelease | null {
  const tagName = typeof raw.tag_name === "string" ? raw.tag_name : "";
  if (!tagName || raw.draft === true) return null;

  const rawAssets = Array.isArray(raw.assets) ? (raw.assets as RawAsset[]) : [];
  const assets: GitHubReleaseAsset[] = [];

  for (const a of rawAssets) {
    const name = typeof a.name === "string" ? a.name : "";
    const url = typeof a.browser_download_url === "string" ? a.browser_download_url : "";
    if (!name || !url || !isSafeGithubAssetUrl(url)) continue;
    assets.push({
      name,
      size: typeof a.size === "number" ? a.size : 0,
      downloadCount: typeof a.download_count === "number" ? a.download_count : 0,
      browserDownloadUrl: url,
    });
  }

  const exeAssets = assets.filter((a) => a.name.toLowerCase().endsWith(".exe"));
  const portableExe =
    exeAssets.find((a) => a.name.toLowerCase().includes("portable")) ??
    exeAssets.find((a) => !a.name.toLowerCase().includes("setup")) ??
    null;
  const setupExe = exeAssets.find((a) => a.name.toLowerCase().includes("setup")) ?? null;
  const androidApk = assets.find((a) => a.name.toLowerCase().endsWith(".apk")) ?? null;
  const hasIntegrityManifest = assets.some((a) => a.name === "latest.yml");

  return {
    id: typeof raw.id === "number" ? raw.id : Date.now(),
    tagName,
    version: tagName.replace(/^v/i, ""),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : tagName,
    publishedAt: typeof raw.published_at === "string" ? raw.published_at : "",
    htmlUrl:
      typeof raw.html_url === "string"
        ? raw.html_url
        : `https://github.com/${APP_CONFIG.githubRepo}/releases/tag/${tagName}`,
    body: typeof raw.body === "string" ? raw.body : "",
    prerelease: raw.prerelease === true,
    portableExe,
    setupExe,
    androidApk,
    hasIntegrityManifest,
    assets,
  };
}

export async function fetchGitHubReleases(forceRefresh = false): Promise<ReleasesFetchResult> {
  if (!forceRefresh && memoryCache && Date.now() - memoryCache.ts < CACHE_TTL_MS) {
    return {
      releases: memoryCache.releases,
      latest: memoryCache.releases[0] ?? null,
      fromCache: true,
      error: null,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`https://api.github.com/repos/${APP_CONFIG.githubRepo}/releases`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(
        res.status === 403
          ? "GitHub API rate limit temporarily reached. Please retry in a moment."
          : `GitHub Releases returned HTTP ${res.status}.`,
      );
    }

    const payload = (await res.json()) as unknown;
    if (!Array.isArray(payload)) {
      throw new Error("Unexpected response format from GitHub Releases.");
    }

    const parsed = (payload as RawRelease[])
      .map(parseRelease)
      .filter((r): r is ParsedGitHubRelease => r !== null);

    if (parsed.length === 0) {
      throw new Error("No published releases were found on GitHub.");
    }

    memoryCache = { ts: Date.now(), releases: parsed };
    return {
      releases: parsed,
      latest: parsed[0] ?? null,
      fromCache: false,
      error: null,
    };
  } catch (err) {
    const msg =
      err instanceof DOMException && err.name === "AbortError"
        ? "Timed out contacting GitHub Releases API."
        : err instanceof Error
          ? err.message
          : "Unable to contact GitHub Releases.";
    return {
      releases: memoryCache?.releases ?? [],
      latest: memoryCache?.releases[0] ?? null,
      fromCache: Boolean(memoryCache),
      error: msg,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Triggers a direct binary download for a verified Windows `.exe` or Android `.apk` release asset.
 * Refuses unsupported extensions, source archives, or unverified hosts.
 */
export function triggerDirectReleaseDownload(
  asset: GitHubReleaseAsset | null,
  allowedExtensions: string[] = [".exe", ".apk"],
): {
  started: boolean;
  reason?: string;
} {
  if (!asset) {
    return {
      started: false,
      reason: "Requested release binary was not found in the fetched GitHub release.",
    };
  }
  const url = asset.browserDownloadUrl;
  const lower = url.toLowerCase();
  const hasAllowedExt = allowedExtensions.some((ext) => lower.endsWith(ext));
  if (!isSafeGithubAssetUrl(url) || !hasAllowedExt) {
    return {
      started: false,
      reason: "Blocked download because the release asset is not a verified GitHub binary.",
    };
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = asset.name;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { started: true };
}

/**
 * Triggers a direct binary download specifically for a Windows `.exe` asset.
 */
export function triggerDirectExeDownload(asset: GitHubReleaseAsset | null): {
  started: boolean;
  reason?: string;
} {
  return triggerDirectReleaseDownload(asset, [".exe"]);
}
