import type { CredentialVault } from "../index.ts";

export interface ElectronDesktopVaultBridge {
  vaultSet(referenceId: string, secret: string): Promise<void>;
  vaultGet(referenceId: string): Promise<string | null>;
  vaultDelete(referenceId: string): Promise<void>;
}

/**
 * Delegates secret storage to Electron main-process `safeStorage` (Windows DPAPI) via preload IPC.
 */
export class ElectronCredentialVault implements CredentialVault {
  public readonly kind = "electron-safe-storage" as const;
  public readonly hardwareBacked = true;
  private readonly bridge: ElectronDesktopVaultBridge;

  constructor(bridge: ElectronDesktopVaultBridge) {
    this.bridge = bridge;
  }

  setSecret(referenceId: string, secret: string): Promise<void> {
    return this.bridge.vaultSet(referenceId, secret);
  }

  getSecret(referenceId: string): Promise<string | null> {
    return this.bridge.vaultGet(referenceId);
  }

  deleteSecret(referenceId: string): Promise<void> {
    return this.bridge.vaultDelete(referenceId);
  }
}
