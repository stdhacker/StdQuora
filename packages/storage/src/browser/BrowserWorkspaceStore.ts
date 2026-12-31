import type {
  Conversation,
  LocalAllowanceLimit,
  NeutralMessage,
  ProviderConnection,
  UsageEvent,
} from "@std-quora/shared";
import type { WorkspaceStore, MemoryWorkspaceData } from "../index.ts";

const DB_NAME = "std-quora-workspace";
const MEMORY_STORAGE_KEY = "stdquora.memory.workspace.v1";
const STORES = ["conversations", "messages", "connections", "usageEvents", "localLimits"] as const;

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const storeName of STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          const keyPath = storeName === "localLimits" ? "connectionId" : "id";
          db.createObjectStore(storeName, { keyPath });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open workspace IndexedDB"));
  });
}

async function getAllFromStore<T>(storeName: (typeof STORES)[number]): Promise<T[]> {
  if (typeof globalThis.indexedDB === "undefined") return [];
  const db = await openWorkspaceDb();
  const rows = await new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`Failed to read ${storeName}`));
  });
  db.close();
  return rows;
}

async function putToStore<T extends object>(
  storeName: (typeof STORES)[number],
  value: T,
): Promise<void> {
  if (typeof globalThis.indexedDB === "undefined") return;
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed to write ${storeName}`));
  });
  db.close();
}

async function deleteFromStore(storeName: (typeof STORES)[number], id: string): Promise<void> {
  if (typeof globalThis.indexedDB === "undefined") return;
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed to delete from ${storeName}`));
  });
  db.close();
}

async function clearStore(storeName: (typeof STORES)[number]): Promise<void> {
  if (typeof globalThis.indexedDB === "undefined") return;
  const db = await openWorkspaceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed to clear ${storeName}`));
  });
  db.close();
}

/**
 * Local IndexedDB workspace store for conversations, neutral messages, connection metadata,
 * usage events, and local allowance limits. Raw API keys are NEVER stored here.
 */
export class BrowserWorkspaceStore implements WorkspaceStore {
  async listConversations(): Promise<Conversation[]> {
    const rows = await getAllFromStore<Conversation>("conversations");
    return rows.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async saveConversation(conversation: Conversation): Promise<void> {
    await putToStore("conversations", conversation);
  }

  async deleteConversation(id: string): Promise<void> {
    await deleteFromStore("conversations", id);
    const msgs = await this.listMessages(id);
    for (const msg of msgs) {
      await deleteFromStore("messages", msg.id);
    }
  }

  async listMessages(conversationId: string): Promise<NeutralMessage[]> {
    const all = await getAllFromStore<NeutralMessage>("messages");
    return all
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  async saveMessage(message: NeutralMessage): Promise<void> {
    await putToStore("messages", message);
  }

  async listConnections(): Promise<ProviderConnection[]> {
    return getAllFromStore<ProviderConnection>("connections");
  }

  async saveConnection(connection: ProviderConnection): Promise<void> {
    await putToStore("connections", connection);
  }

  async deleteConnection(id: string): Promise<void> {
    await deleteFromStore("connections", id);
  }

  async replaceConnections(connections: readonly ProviderConnection[]): Promise<void> {
    await clearStore("connections");
    for (const conn of connections) {
      await putToStore("connections", conn);
    }
  }

  async recordUsageEvent(event: UsageEvent): Promise<void> {
    await putToStore("usageEvents", event);
  }

  async listUsageEvents(): Promise<UsageEvent[]> {
    const all = await getAllFromStore<UsageEvent>("usageEvents");
    return all.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }

  async clearUsageEvents(): Promise<void> {
    await clearStore("usageEvents");
  }

  async listLocalAllowanceLimits(): Promise<LocalAllowanceLimit[]> {
    return getAllFromStore<LocalAllowanceLimit>("localLimits");
  }

  async saveLocalAllowanceLimit(limit: LocalAllowanceLimit): Promise<void> {
    await putToStore("localLimits", limit);
  }

  async loadMemoryWorkspace(): Promise<MemoryWorkspaceData> {
    if (typeof globalThis.localStorage !== "undefined") {
      try {
        const raw = globalThis.localStorage.getItem(MEMORY_STORAGE_KEY);
        if (raw) return JSON.parse(raw) as MemoryWorkspaceData;
      } catch {
        // Ignore parse failures
      }
    }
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

  async saveMemoryWorkspace(data: MemoryWorkspaceData): Promise<void> {
    if (typeof globalThis.localStorage !== "undefined") {
      try {
        globalThis.localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }
    }
  }
}
