import type { CredentialVault } from "../index.ts";

export interface CapacitorSecureStorageLike {
  set(options: { key: string; value: string }): Promise<unknown>;
  get(options: { key: string }): Promise<{ value: string | null }>;
  remove(options: { key: string }): Promise<unknown>;
}

/**
 * Delegates secret storage to Capacitor Android Keystore AES-256-GCM native secure storage.
 */
export class CapacitorCredentialVault implements CredentialVault {
  public readonly kind = "capacitor-keystore" as const;
  public readonly hardwareBacked = true;
  private readonly plugin: CapacitorSecureStorageLike;

  constructor(plugin: CapacitorSecureStorageLike) {
    this.plugin = plugin;
  }

  async setSecret(referenceId: string, secret: string): Promise<void> {
    await this.plugin.set({ key: referenceId, value: secret });
  }

  async getSecret(referenceId: string): Promise<string | null> {
    try {
      const res = await this.plugin.get({ key: referenceId });
      return res?.value ?? null;
    } catch {
      return null;
    }
  }

  async deleteSecret(referenceId: string): Promise<void> {
    try {
      await this.plugin.remove({ key: referenceId });
    } catch {
      // Missing keys are safe to ignore on delete.
    }
  }
}
