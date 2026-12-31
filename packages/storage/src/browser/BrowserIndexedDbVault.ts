import type { CredentialVault } from "../index.ts";

const DB_NAME = "std-quora-vault";
const STORE_NAME = "secrets";

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB vault"));
  });
}

/**
 * Browser-only CredentialVault backed by IndexedDB.
 * Note: browsers do not provide hardware-backed secret isolation; UI discloses this limitation.
 */
export class BrowserIndexedDbVault implements CredentialVault {
  public readonly kind = "browser-indexeddb" as const;
  public readonly hardwareBacked = false;
  private readonly memoryFallback = new Map<string, string>();

  async setSecret(referenceId: string, secret: string): Promise<void> {
    if (typeof globalThis.indexedDB === "undefined") {
      this.memoryFallback.set(referenceId, secret);
      return;
    }
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(secret, referenceId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to write secret"));
    });
    db.close();
  }

  async getSecret(referenceId: string): Promise<string | null> {
    if (typeof globalThis.indexedDB === "undefined") {
      return this.memoryFallback.get(referenceId) ?? null;
    }
    const db = await openVaultDb();
    const result = await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(referenceId);
      req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => reject(req.error ?? new Error("Failed to read secret"));
    });
    db.close();
    return result;
  }

  async deleteSecret(referenceId: string): Promise<void> {
    if (typeof globalThis.indexedDB === "undefined") {
      this.memoryFallback.delete(referenceId);
      return;
    }
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(referenceId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to delete secret"));
    });
    db.close();
  }
}
