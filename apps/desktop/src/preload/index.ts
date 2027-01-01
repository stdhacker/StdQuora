import type { MemoryWorkspaceData } from "@std-quora/storage";
import { contextBridge, ipcRenderer } from "electron";

export interface DesktopSecurityStatus {
  platform: string;
  safeStorageAvailable: boolean;
  contextIsolation: boolean;
  dataDir: string;
  systemThemeDark?: boolean;
}

const desktopBridge = {
  getSecurityStatus: (): Promise<DesktopSecurityStatus> =>
    ipcRenderer.invoke("desktop:get-security-status") as Promise<DesktopSecurityStatus>,
  getDiagnostics: (): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke("desktop:get-diagnostics") as Promise<Record<string, unknown>>,
  openLogs: (): Promise<{ ok: boolean; path: string }> =>
    ipcRenderer.invoke("desktop:open-logs") as Promise<{ ok: boolean; path: string }>,
  log: (level: "info" | "warn" | "error", msg: string): Promise<void> =>
    ipcRenderer.invoke("desktop:log", level, msg) as Promise<void>,
  vaultSet: (referenceId: string, secret: string): Promise<void> =>
    ipcRenderer.invoke("desktop:vault-set", referenceId, secret) as Promise<void>,
  vaultGet: (referenceId: string): Promise<string | null> =>
    ipcRenderer.invoke("desktop:vault-get", referenceId) as Promise<string | null>,
  vaultDelete: (referenceId: string): Promise<void> =>
    ipcRenderer.invoke("desktop:vault-delete", referenceId) as Promise<void>,
  storeRead: <T>(fileKey: string, fallback: T): Promise<T> =>
    ipcRenderer.invoke("desktop:store-read", fileKey, fallback) as Promise<T>,
  storeWrite: (fileKey: string, value: unknown): Promise<void> =>
    ipcRenderer.invoke("desktop:store-write", fileKey, value) as Promise<void>,
  loadMemory: (): Promise<MemoryWorkspaceData> =>
    ipcRenderer.invoke("desktop:memory-load") as Promise<MemoryWorkspaceData>,
  saveMemory: (data: MemoryWorkspaceData): Promise<void> =>
    ipcRenderer.invoke("desktop:memory-save", data) as Promise<void>,
  createSqliteBackup: (reason?: string): Promise<string | null> =>
    ipcRenderer.invoke("desktop:sqlite-backup", reason) as Promise<string | null>,
  getSqliteDiagnostics: (): Promise<Record<string, unknown> | null> =>
    ipcRenderer.invoke("desktop:sqlite-diagnostics") as Promise<Record<string, unknown> | null>,
  saveExport: (payload: {
    defaultFilename: string;
    filters: Array<{ name: string; extensions: string[] }>;
    content: string;
    isPdfHtml?: boolean;
  }): Promise<{ saved: boolean; cancelled?: boolean; filePath?: string; error?: string }> =>
    ipcRenderer.invoke("desktop:save-export", payload) as Promise<{
      saved: boolean;
      cancelled?: boolean;
      filePath?: string;
      error?: string;
    }>,
  checkUpdates: (): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke("desktop:check-updates") as Promise<Record<string, unknown>>,
  downloadUpdate: (payload: {
    downloadUrl: string;
    checksumManifestUrl?: string | null;
    version: string;
  }): Promise<{ ok: boolean; filePath?: string; verified?: boolean; message?: string }> =>
    ipcRenderer.invoke("desktop:download-update", payload) as Promise<{
      ok: boolean;
      filePath?: string;
      verified?: boolean;
      message?: string;
    }>,
  installUpdate: (): Promise<{ ok: boolean; message?: string }> =>
    ipcRenderer.invoke("desktop:install-update") as Promise<{ ok: boolean; message?: string }>,
  getLoginItemSettings: (): Promise<{ openAtLogin: boolean; supported: boolean }> =>
    ipcRenderer.invoke("desktop:get-login-item") as Promise<{
      openAtLogin: boolean;
      supported: boolean;
    }>,
  setLoginItemSettings: (
    openAtLogin: boolean,
  ): Promise<{ openAtLogin: boolean; supported: boolean }> =>
    ipcRenderer.invoke("desktop:set-login-item", openAtLogin) as Promise<{
      openAtLogin: boolean;
      supported: boolean;
    }>,
  winMinimize: (): Promise<void> => ipcRenderer.invoke("desktop:win-minimize") as Promise<void>,
  winMaximize: (): Promise<boolean> =>
    ipcRenderer.invoke("desktop:win-maximize") as Promise<boolean>,
  winClose: (): Promise<void> => ipcRenderer.invoke("desktop:win-close") as Promise<void>,
  openMainWindow: (): Promise<void> =>
    ipcRenderer.invoke("desktop:open-main-window") as Promise<void>,
};

contextBridge.exposeInMainWorld("stdQuoraDesktop", desktopBridge);
