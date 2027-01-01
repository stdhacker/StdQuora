import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeTheme,
  safeStorage,
  session,
  shell,
} from "electron";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { APP_CONFIG } from "@std-quora/shared";
import type {
  Conversation,
  LocalAllowanceLimit,
  NeutralMessage,
  ProviderConnection,
  UsageEvent,
} from "@std-quora/shared";
import { SqliteMemoryDatabase, type MemoryWorkspaceSnapshot } from "./SqliteMemoryDatabase.ts";

app.setName(APP_CONFIG.name);

type DesktopStorageMode = "portable-local" | "portable-appdata-fallback" | "installed";

function resolveUserDataStrategy(): {
  userDataDir: string;
  storageMode: DesktopStorageMode;
  storageWarning: string | null;
} {
  const appDataDir = join(app.getPath("appData"), APP_CONFIG.name);
  const portableExecDir = process.env["PORTABLE_EXECUTABLE_DIR"]?.trim();
  if (!portableExecDir) {
    return { userDataDir: appDataDir, storageMode: "installed", storageWarning: null };
  }

  const portableDataDir = join(portableExecDir, "STD QUORA Data");
  const probePath = join(portableDataDir, `.write-probe-${process.pid}`);
  try {
    mkdirSync(portableDataDir, { recursive: true });
    writeFileSync(probePath, "ok", "utf8");
    unlinkSync(probePath);
    return {
      userDataDir: portableDataDir,
      storageMode: "portable-local",
      storageWarning: null,
    };
  } catch {
    return {
      userDataDir: appDataDir,
      storageMode: "portable-appdata-fallback",
      storageWarning:
        "Portable executable folder is read-only or restricted; using %APPDATA%\\STD QUORA instead.",
    };
  }
}

const resolvedStorage = resolveUserDataStrategy();
app.setPath("userData", resolvedStorage.userDataDir);

/**
 * All desktop app data (SQLite DB, backups, attachments, indexes, logs, encrypted vault)
 * lives in portable `STD QUORA Data` (when running writable Portable EXE) or `%APPDATA%\STD QUORA`.
 */
function getAppDataDir(): string {
  const dir = app.getPath("userData");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function getLogsDir(): string {
  const dir = join(getAppDataDir(), "logs");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function redactSecretLikeText(input: string): string {
  return input
    .replace(
      /\b(AIza[0-9A-Za-z\-_]{20,}|gsk_[0-9A-Za-z]{16,}|sk-[0-9A-Za-z\-_]{16,}|AQ\.[0-9A-Za-z\-_]{16,})\b/g,
      "[REDACTED]",
    )
    .trim();
}

const MAX_APP_LOG_BYTES = 1_048_576;

function appendAppLog(level: "info" | "warn" | "error", message: string): void {
  try {
    const logsDir = getLogsDir();
    const logPath = join(logsDir, "app.log");
    if (existsSync(logPath) && statSync(logPath).size >= MAX_APP_LOG_BYTES) {
      try {
        renameSync(logPath, join(logsDir, "app.log.1"));
      } catch {
        // Ignore rotation failure cleanly
      }
    }
    const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${redactSecretLikeText(message)}\n`;
    appendFileSync(logPath, line, "utf8");
  } catch {
    // Do not crash on log write errors
  }
}

function readJsonFile<T>(filename: string, fallback: T): T {
  const filePath = join(getAppDataDir(), filename);
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filename: string, value: unknown): void {
  const filePath = join(getAppDataDir(), filename);
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(value, null, 2), "utf8");
  renameSync(tmpPath, filePath);
}

function compareSemver(a: string, b: string): number {
  const clean = (v: string): number[] =>
    v
      .replace(/^v/i, "")
      .split("-")[0]!
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

interface PendingVerifiedUpdate {
  version: string;
  filePath: string;
  expectedSha512Base64: string;
}

let mainWindowRef: BrowserWindow | null = null;
let quickWindowRef: BrowserWindow | null = null;
let pendingVerifiedUpdate: PendingVerifiedUpdate | null = null;
let sqliteDb: SqliteMemoryDatabase | null = null;
let globalShortcutRegistered = false;

function toggleQuickMiniWindow(): void {
  if (quickWindowRef && !quickWindowRef.isDestroyed()) {
    if (quickWindowRef.isVisible()) {
      quickWindowRef.hide();
    } else {
      quickWindowRef.show();
      quickWindowRef.focus();
    }
    return;
  }

  const iconPath = join(__dirname, "../../build/icon.png");
  const quickWin = new BrowserWindow({
    width: 580,
    height: 460,
    minWidth: 420,
    minHeight: 340,
    frame: false,
    titleBarStyle: "hidden",
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    backgroundColor: "#0b0f17",
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  quickWindowRef = quickWin;
  quickWin.on("closed", () => {
    quickWindowRef = null;
  });
  quickWin.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith("https://")) {
      void shell.openExternal(details.url);
    }
    return { action: "deny" };
  });
  quickWin.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env["ELECTRON_RENDERER_URL"];
    if (devUrl && url.startsWith(devUrl)) {
      return;
    }
    if (!url.startsWith("file://")) {
      event.preventDefault();
    }
  });

  const rendererUrl = process.env["ELECTRON_RENDERER_URL"];
  if (rendererUrl) {
    void quickWin.loadURL(`${rendererUrl}?quick=1`);
  } else {
    void quickWin.loadFile(join(__dirname, "../renderer/index.html"), {
      query: { quick: "1" },
    });
  }
}

function createMainWindow(): void {
  const iconPath = join(__dirname, "../../build/icon.png");
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 780,
    minHeight: 580,
    frame: false,
    titleBarStyle: "hidden",
    title: APP_CONFIG.name,
    backgroundColor: "#0b0f17",
    autoHideMenuBar: true,
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  mainWindowRef = mainWindow;

  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith("https://")) {
      void shell.openExternal(details.url);
    }
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env["ELECTRON_RENDERER_URL"];
    if (devUrl && url.startsWith(devUrl)) {
      return;
    }
    if (!url.startsWith("file://")) {
      event.preventDefault();
    }
  });

  const rendererUrl = process.env["ELECTRON_RENDERER_URL"];
  if (rendererUrl) {
    void mainWindow.loadURL(rendererUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

void app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const dataRoot = getAppDataDir();
  sqliteDb = new SqliteMemoryDatabase(dataRoot);
  const migrated = sqliteDb.migrateLegacyJsonDirectory(join(app.getPath("home"), "STDQUORA"));
  if (migrated) {
    appendAppLog("info", "Migrated legacy JSON workspace non-destructively into SQLite.");
  }
  if (sqliteDb.corruptionRecovered) {
    appendAppLog(
      "warn",
      "Detected database integrity issue; preserved corrupt copy and recovered.",
    );
  }
  try {
    const diag = sqliteDb.getDiagnostics();
    const todayPrefix = `stdquora-auto-${new Date().toISOString().slice(0, 10)}`;
    if (!diag.backupFiles.some((f) => f.startsWith(todayPrefix))) {
      sqliteDb.createSqliteBackup("auto");
    }
  } catch (err) {
    appendAppLog(
      "warn",
      `Auto-backup check failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  appendAppLog("info", `Started ${APP_CONFIG.name} v${APP_CONFIG.version}`);

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://* http://localhost:* http://127.0.0.1:*;",
        ],
      },
    });
  });

  ipcMain.handle("desktop:get-security-status", () => ({
    platform: process.platform,
    safeStorageAvailable: safeStorage.isEncryptionAvailable(),
    contextIsolation: true,
    dataDir: getAppDataDir(),
    systemThemeDark: nativeTheme.shouldUseDarkColors,
  }));

  ipcMain.handle("desktop:get-diagnostics", () => {
    const dataDir = getAppDataDir();
    const sqliteDiag = sqliteDb?.getDiagnostics();
    const vaultPath = join(dataDir, "keys.vault.json");
    return {
      appName: APP_CONFIG.name,
      appVersion: APP_CONFIG.version,
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      storageMode: resolvedStorage.storageMode,
      storageWarning: resolvedStorage.storageWarning,
      globalShortcutRegistered,
      dataDir,
      logsDir: getLogsDir(),
      safeStorageAvailable: safeStorage.isEncryptionAvailable(),
      vaultBytes: existsSync(vaultPath) ? statSync(vaultPath).size : 0,
      sqliteDbSizeBytes: sqliteDiag?.dbSizeBytes ?? 0,
      sqliteSchemaVersion: sqliteDiag?.schemaVersion ?? 0,
      sqliteIntegrityStatus: sqliteDiag?.integrityStatus ?? "unavailable",
      sqliteBackupCount: sqliteDiag?.backupFiles.length ?? 0,
    };
  });

  ipcMain.handle("desktop:get-login-item", () => {
    const supported = process.platform === "win32" || process.platform === "darwin";
    if (!supported) return { openAtLogin: false, supported: false };
    try {
      const login = app.getLoginItemSettings();
      return { openAtLogin: Boolean(login.openAtLogin), supported: true };
    } catch {
      return { openAtLogin: false, supported: false };
    }
  });

  ipcMain.handle("desktop:set-login-item", (_event, openAtLogin: boolean) => {
    const supported = process.platform === "win32" || process.platform === "darwin";
    if (!supported) return { openAtLogin: false, supported: false };
    try {
      const exeTarget = process.env["PORTABLE_EXECUTABLE_FILE"]?.trim() || app.getPath("exe");
      app.setLoginItemSettings({
        openAtLogin: Boolean(openAtLogin),
        path: exeTarget,
      });
      const updated = app.getLoginItemSettings();
      return { openAtLogin: Boolean(updated.openAtLogin), supported: true };
    } catch (err) {
      appendAppLog(
        "warn",
        `Login item update failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { openAtLogin: false, supported: false };
    }
  });

  ipcMain.handle("desktop:open-logs", async () => {
    const logsDir = getLogsDir();
    await shell.openPath(logsDir);
    return { ok: true, path: logsDir };
  });

  ipcMain.handle("desktop:log", (_event, level: "info" | "warn" | "error", msg: string) => {
    appendAppLog(level, msg);
  });

  ipcMain.handle("desktop:vault-set", (_event, referenceId: string, secret: string) => {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("OS safeStorage encryption is unavailable; refusing plaintext storage.");
    }
    const encrypted = safeStorage.encryptString(secret).toString("base64");
    const map = readJsonFile<Record<string, string>>("keys.vault.json", {});
    map[referenceId] = encrypted;
    writeJsonFile("keys.vault.json", map);
  });

  ipcMain.handle("desktop:vault-get", (_event, referenceId: string): string | null => {
    if (!safeStorage.isEncryptionAvailable()) {
      return null;
    }
    const map = readJsonFile<Record<string, string>>("keys.vault.json", {});
    const b64 = map[referenceId];
    if (!b64) return null;
    try {
      return safeStorage.decryptString(Buffer.from(b64, "base64"));
    } catch {
      return null;
    }
  });

  ipcMain.handle("desktop:vault-delete", (_event, referenceId: string) => {
    const map = readJsonFile<Record<string, string>>("keys.vault.json", {});
    if (referenceId in map) {
      delete map[referenceId];
      writeJsonFile("keys.vault.json", map);
    }
  });

  ipcMain.handle("desktop:store-read", (_event, fileKey: string, fallback: unknown) => {
    const allowed = new Set([
      "chats.json",
      "connections.json",
      "usage.json",
      "settings.json",
      "profile.json",
      "admin.vault.json",
    ]);
    if (!allowed.has(fileKey)) {
      throw new Error(`Disallowed store file: ${fileKey}`);
    }
    if (sqliteDb) {
      if (fileKey === "chats.json") return sqliteDb.readChatsPayload();
      if (fileKey === "connections.json") return sqliteDb.readConnections();
      if (fileKey === "usage.json") return sqliteDb.readUsagePayload();
      return sqliteDb.getKv(fileKey, fallback);
    }
    return readJsonFile(fileKey, fallback);
  });

  ipcMain.handle("desktop:store-write", (_event, fileKey: string, value: unknown) => {
    const allowed = new Set([
      "chats.json",
      "connections.json",
      "usage.json",
      "settings.json",
      "profile.json",
      "admin.vault.json",
    ]);
    if (!allowed.has(fileKey)) {
      throw new Error(`Disallowed store file: ${fileKey}`);
    }
    if (sqliteDb) {
      if (fileKey === "chats.json") {
        const payload = value as { conversations?: Conversation[]; messages?: NeutralMessage[] };
        sqliteDb.writeChatsPayload({
          conversations: Array.isArray(payload?.conversations) ? payload.conversations : [],
          messages: Array.isArray(payload?.messages) ? payload.messages : [],
        });
        return;
      }
      if (fileKey === "connections.json") {
        sqliteDb.writeConnections(Array.isArray(value) ? (value as ProviderConnection[]) : []);
        return;
      }
      if (fileKey === "usage.json") {
        const payload = value as { events?: UsageEvent[]; limits?: LocalAllowanceLimit[] };
        sqliteDb.writeUsagePayload({
          events: Array.isArray(payload?.events) ? payload.events : [],
          limits: Array.isArray(payload?.limits) ? payload.limits : [],
        });
        return;
      }
      sqliteDb.setKv(fileKey, value);
      return;
    }
    writeJsonFile(fileKey, value);
  });

  ipcMain.handle("desktop:memory-load", () => {
    if (!sqliteDb) {
      return {
        projects: [],
        memories: [],
        memoryVersions: [],
        summaries: [],
        timelineEvents: [],
        fileReferences: [],
        retrievalLogs: [],
      };
    }
    return sqliteDb.loadMemoryWorkspaceSnapshot();
  });

  ipcMain.handle("desktop:memory-save", (_event, data: MemoryWorkspaceSnapshot) => {
    if (!sqliteDb) return;
    sqliteDb.saveMemoryWorkspaceSnapshot(data);
  });

  ipcMain.handle("desktop:sqlite-backup", (_event, reason?: string) => {
    if (!sqliteDb) return null;
    return sqliteDb.createSqliteBackup(reason || "manual");
  });

  ipcMain.handle("desktop:sqlite-diagnostics", () => {
    if (!sqliteDb) return null;
    return sqliteDb.getDiagnostics();
  });

  ipcMain.handle(
    "desktop:save-export",
    async (
      _event,
      payload: {
        defaultFilename: string;
        filters: Array<{ name: string; extensions: string[] }>;
        content: string;
        isPdfHtml?: boolean;
      },
    ) => {
      const targetWindow = mainWindowRef ?? BrowserWindow.getFocusedWindow();
      const saveOpts: Electron.SaveDialogOptions = {
        defaultPath: payload.defaultFilename,
        filters: payload.filters,
      };
      const dialogRes = targetWindow
        ? await dialog.showSaveDialog(targetWindow, saveOpts)
        : await dialog.showSaveDialog(saveOpts);

      if (dialogRes.canceled || !dialogRes.filePath) {
        return { saved: false, cancelled: true };
      }

      if (payload.isPdfHtml) {
        const pdfWin = new BrowserWindow({
          show: false,
          width: 820,
          height: 1100,
          webPreferences: {
            sandbox: true,
            nodeIntegration: false,
            contextIsolation: true,
            javascript: false,
          },
        });
        try {
          await pdfWin.loadURL(
            `data:text/html;charset=utf-8,${encodeURIComponent(payload.content)}`,
          );
          const pdfBuffer = await pdfWin.webContents.printToPDF({
            printBackground: true,
            pageSize: "A4",
            margins: { top: 0.6, bottom: 0.65, left: 0.5, right: 0.5 },
            displayHeaderFooter: true,
            headerTemplate: "<div></div>",
            footerTemplate:
              '<div style="font-family:sans-serif;font-size:9px;color:#64748b;width:100%;display:flex;justify-content:space-between;padding:0 28px;"><span>STD QUORA Export</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
          });
          writeFileSync(dialogRes.filePath, pdfBuffer);
          return { saved: true, filePath: dialogRes.filePath };
        } finally {
          pdfWin.destroy();
        }
      }

      writeFileSync(dialogRes.filePath, payload.content, "utf8");
      return { saved: true, filePath: dialogRes.filePath };
    },
  );

  // Honest Windows Update Checker against GitHub Releases (verifies release & SHA-512 integrity before install).
  ipcMain.handle("desktop:check-updates", async () => {
    const currentVersion = APP_CONFIG.version;
    try {
      const res = await fetch(
        `https://api.github.com/repos/${APP_CONFIG.githubRepo}/releases/latest`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": `${APP_CONFIG.slug}/${currentVersion}`,
          },
        },
      );
      if (res.status === 404) {
        return {
          status: "no-release",
          currentVersion,
          message: "No published GitHub releases found yet for this repository.",
        };
      }
      if (!res.ok) {
        return {
          status: "error",
          currentVersion,
          message: `Update check returned HTTP ${res.status}.`,
        };
      }
      const release = (await res.json()) as {
        tag_name?: string;
        body?: string;
        html_url?: string;
        assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
      };
      const latestVersion = (release.tag_name ?? "").replace(/^v/i, "");
      if (!latestVersion || compareSemver(latestVersion, currentVersion) <= 0) {
        return {
          status: "up-to-date",
          currentVersion,
          latestVersion: latestVersion || currentVersion,
          releaseNotes: release.body ?? "",
          message: "You are on the latest available version.",
        };
      }

      const exeAsset = (release.assets ?? []).find((a) =>
        (a.name ?? "").toLowerCase().endsWith(".exe"),
      );
      const ymlAsset = (release.assets ?? []).find((a) => (a.name ?? "") === "latest.yml");

      return {
        status: "available",
        currentVersion,
        latestVersion,
        releaseNotes: release.body ?? "",
        releaseUrl: release.html_url,
        assetName: exeAsset?.name ?? null,
        downloadUrl: exeAsset?.browser_download_url ?? null,
        checksumManifestUrl: ymlAsset?.browser_download_url ?? null,
        verifiedIntegritySupported: Boolean(ymlAsset?.browser_download_url),
        message: `Version ${latestVersion} is available.`,
      };
    } catch (err) {
      appendAppLog(
        "warn",
        `Update check error: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        status: "error",
        currentVersion,
        message: err instanceof Error ? err.message : "Failed checking for updates.",
      };
    }
  });

  ipcMain.handle(
    "desktop:download-update",
    async (
      _event,
      payload: { downloadUrl: string; checksumManifestUrl?: string | null; version: string },
    ) => {
      if (!payload.downloadUrl.startsWith("https://github.com/")) {
        return { ok: false, message: "Blocked unverified update URL outside GitHub Releases." };
      }
      if (!payload.checksumManifestUrl) {
        return {
          ok: false,
          message:
            "Missing latest.yml SHA-512 integrity manifest; refusing to download unverified binary.",
        };
      }

      try {
        const ymlRes = await fetch(payload.checksumManifestUrl);
        if (!ymlRes.ok) {
          return {
            ok: false,
            message: `Could not fetch checksum manifest (HTTP ${ymlRes.status}).`,
          };
        }
        const ymlText = await ymlRes.text();
        const shaMatch = ymlText.match(/sha512:\s*([A-Za-z0-9+/=]+)/);
        const expectedSha512 = shaMatch?.[1];
        if (!expectedSha512) {
          return { ok: false, message: "SHA-512 checksum missing from release manifest." };
        }

        const binRes = await fetch(payload.downloadUrl);
        if (!binRes.ok || !binRes.body) {
          return { ok: false, message: `Download failed (HTTP ${binRes.status}).` };
        }
        const arrayBuf = await binRes.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const actualSha512 = createHash("sha512").update(buf).digest("base64");
        if (actualSha512 !== expectedSha512) {
          return {
            ok: false,
            message: "Downloaded binary failed SHA-512 integrity verification and was discarded.",
          };
        }

        const dest = join(
          tmpdir(),
          `STDQUORA-update-${payload.version.replace(/[^\w.-]/g, "")}.exe`,
        );
        writeFileSync(dest, buf);
        pendingVerifiedUpdate = {
          version: payload.version,
          filePath: dest,
          expectedSha512Base64: expectedSha512,
        };
        appendAppLog("info", `Verified downloaded update v${payload.version}`);
        return { ok: true, filePath: dest, verified: true };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : "Update download interrupted.",
        };
      }
    },
  );

  ipcMain.handle("desktop:install-update", async () => {
    if (!pendingVerifiedUpdate || !existsSync(pendingVerifiedUpdate.filePath)) {
      return { ok: false, message: "No verified update file ready to install." };
    }
    const actualSha512 = createHash("sha512")
      .update(readFileSync(pendingVerifiedUpdate.filePath))
      .digest("base64");
    if (actualSha512 !== pendingVerifiedUpdate.expectedSha512Base64) {
      return { ok: false, message: "Update file integrity check failed before launch." };
    }
    await shell.openPath(pendingVerifiedUpdate.filePath);
    app.quit();
    return { ok: true };
  });

  ipcMain.handle("desktop:win-minimize", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });

  ipcMain.handle("desktop:win-maximize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });

  ipcMain.handle("desktop:win-close", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  ipcMain.handle("desktop:open-main-window", () => {
    if (quickWindowRef && !quickWindowRef.isDestroyed()) {
      quickWindowRef.hide();
    }
    if (mainWindowRef && !mainWindowRef.isDestroyed()) {
      if (mainWindowRef.isMinimized()) mainWindowRef.restore();
      mainWindowRef.show();
      mainWindowRef.focus();
    } else {
      createMainWindow();
    }
  });

  createMainWindow();

  try {
    globalShortcutRegistered = globalShortcut.register("Alt+Space", () => {
      toggleQuickMiniWindow();
    });
    if (!globalShortcutRegistered) {
      appendAppLog("warn", "Global Alt+Space shortcut could not be registered (in use by OS/app).");
    }
  } catch (err) {
    globalShortcutRegistered = false;
    appendAppLog(
      "warn",
      `Global Alt+Space registration skipped: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("before-quit", () => {
  sqliteDb?.close();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
