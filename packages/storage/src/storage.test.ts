import { describe, expect, it, vi } from "vitest";
import type { ProviderConnection } from "@std-quora/shared";
import {
  CapacitorCredentialVault,
  ElectronCredentialVault,
  ElectronWorkspaceStore,
  InMemoryCredentialVault,
  InMemoryWorkspaceStore,
  type ElectronDesktopStoreBridge,
} from "./index.ts";

describe("CredentialVault implementations", () => {
  it("stores and deletes secrets in InMemoryCredentialVault", async () => {
    const vault = new InMemoryCredentialVault();
    await vault.setSecret("vault://gemini/1", "AIzaSecret1234");
    expect(await vault.getSecret("vault://gemini/1")).toBe("AIzaSecret1234");
    await vault.deleteSecret("vault://gemini/1");
    expect(await vault.getSecret("vault://gemini/1")).toBeNull();
  });

  it("delegates ElectronCredentialVault to IPC safeStorage bridge", async () => {
    const bridge = {
      vaultSet: vi.fn(async () => {}),
      vaultGet: vi.fn(async () => "decrypted-secret"),
      vaultDelete: vi.fn(async () => {}),
    };
    const vault = new ElectronCredentialVault(bridge);
    expect(vault.hardwareBacked).toBe(true);
    await vault.setSecret("ref-1", "secret");
    expect(await vault.getSecret("ref-1")).toBe("decrypted-secret");
    await vault.deleteSecret("ref-1");
    expect(bridge.vaultSet).toHaveBeenCalledWith("ref-1", "secret");
    expect(bridge.vaultDelete).toHaveBeenCalledWith("ref-1");
  });

  it("delegates CapacitorCredentialVault to native keystore plugin", async () => {
    const plugin = {
      set: vi.fn(async () => ({})),
      get: vi.fn(async () => ({ value: "android-secret" })),
      remove: vi.fn(async () => ({})),
    };
    const vault = new CapacitorCredentialVault(plugin);
    expect(vault.hardwareBacked).toBe(true);
    await vault.setSecret("ref-2", "secret");
    expect(await vault.getSecret("ref-2")).toBe("android-secret");
    await vault.deleteSecret("ref-2");
    expect(plugin.set).toHaveBeenCalledWith({ key: "ref-2", value: "secret" });
  });

  it("persists conversations and deletes associated messages in WorkspaceStore", async () => {
    const store = new InMemoryWorkspaceStore();
    await store.saveConversation({
      id: "c1",
      title: "Test",
      createdAt: "2026-12-30T00:00:00.000Z",
      updatedAt: "2026-12-30T00:00:00.000Z",
      mode: "manual",
      pinned: false,
    });
    await store.saveMessage({
      id: "m1",
      conversationId: "c1",
      role: "user",
      parts: [{ type: "text", text: "Hi" }],
      createdAt: "2026-12-30T00:00:01.000Z",
    });
    expect(await store.listMessages("c1")).toHaveLength(1);
    await store.deleteConversation("c1");
    expect(await store.listMessages("c1")).toHaveLength(0);
  });

  it("serializes concurrent connection mutations without resurrecting deleted entries", async () => {
    const backing = new Map<string, unknown>();
    const bridge: ElectronDesktopStoreBridge = {
      getSecurityStatus: async () => ({
        platform: "win32",
        safeStorageAvailable: true,
        contextIsolation: true,
        dataDir: "mock",
      }),
      vaultSet: async () => {},
      vaultGet: async () => null,
      vaultDelete: async () => {},
      storeRead: async <T>(fileKey: string, fallback: T): Promise<T> => {
        await new Promise((r) => setTimeout(r, 5));
        return (backing.has(fileKey) ? backing.get(fileKey) : fallback) as T;
      },
      storeWrite: async (fileKey: string, value: unknown) => {
        await new Promise((r) => setTimeout(r, 5));
        backing.set(fileKey, structuredClone(value));
      },
    };

    const store = new ElectronWorkspaceStore(bridge);
    const c1: ProviderConnection = {
      id: "c1",
      providerId: "google-gemini",
      ownerScope: "local-user",
      label: "Key 1",
      secureCredentialReference: "vault://1",
      maskedSuffix: "••••1111",
      isDefault: true,
      enabled: true,
      priority: 0,
      status: "healthy",
    };
    const c2: ProviderConnection = {
      ...c1,
      id: "c2",
      label: "Key 2",
      isDefault: false,
      priority: 1,
    };

    await store.replaceConnections([c1, c2]);
    // Simulate concurrent promote c2 + delete c1
    await Promise.all([
      store.saveConnection({ ...c2, isDefault: true }),
      store.deleteConnection("c1"),
    ]);

    const finalList = await store.listConnections();
    expect(finalList.map((c) => c.id)).toEqual(["c2"]);
    expect(finalList[0]?.isDefault).toBe(true);
  });
});
