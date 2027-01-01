import type {
  Conversation,
  LocalAllowanceLimit,
  NeutralMessage,
  ProviderConnection,
  UsageEvent,
  UserProfile,
  UserSettings,
} from "@std-quora/shared";
import type { WorkspaceStore, MemoryWorkspaceData } from "../index.ts";

export interface ElectronDesktopStoreBridge {
  getSecurityStatus(): Promise<{
    platform: string;
    safeStorageAvailable: boolean;
    contextIsolation: boolean;
    dataDir: string;
    systemThemeDark?: boolean;
  }>;
  getDiagnostics?(): Promise<Record<string, unknown>>;
  openLogs?(): Promise<{ ok: boolean; path: string }>;
  log?(level: "info" | "warn" | "error", msg: string): Promise<void>;
  vaultSet(referenceId: string, secret: string): Promise<void>;
  vaultGet(referenceId: string): Promise<string | null>;
  vaultDelete(referenceId: string): Promise<void>;
  storeRead<T>(fileKey: string, fallback: T): Promise<T>;
  storeWrite(fileKey: string, value: unknown): Promise<void>;
  loadMemory?(): Promise<MemoryWorkspaceData>;
  saveMemory?(data: MemoryWorkspaceData): Promise<void>;
  createSqliteBackup?(reason?: string): Promise<string | null>;
  getSqliteDiagnostics?(): Promise<Record<string, unknown> | null>;
  saveExport?(payload: {
    defaultFilename: string;
    filters: Array<{ name: string; extensions: string[] }>;
    content: string;
    isPdfHtml?: boolean;
  }): Promise<{ saved: boolean; cancelled?: boolean; filePath?: string; error?: string }>;
  checkUpdates?(): Promise<Record<string, unknown>>;
  downloadUpdate?(payload: {
    downloadUrl: string;
    checksumManifestUrl?: string | null;
    version: string;
  }): Promise<{ ok: boolean; filePath?: string; verified?: boolean; message?: string }>;
  installUpdate?(): Promise<{ ok: boolean; message?: string }>;
  getLoginItemSettings?(): Promise<{ openAtLogin: boolean; supported: boolean }>;
  setLoginItemSettings?(
    openAtLogin: boolean,
  ): Promise<{ openAtLogin: boolean; supported: boolean }>;
  winMinimize?(): Promise<void>;
  winMaximize?(): Promise<boolean>;
  winClose?(): Promise<void>;
  openMainWindow?(): Promise<void>;
}

interface ChatsPayload {
  conversations: Conversation[];
  messages: NeutralMessage[];
}

interface UsagePayload {
  events: UsageEvent[];
  limits: LocalAllowanceLimit[];
}

/**
 * Persists all desktop app data into %USERPROFILE%\STDQUORA via Electron main-process IPC.
 * Mutations are strictly serialized so concurrent UI actions cannot overwrite each other.
 */
export class ElectronWorkspaceStore implements WorkspaceStore {
  private readonly bridge: ElectronDesktopStoreBridge;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(bridge: ElectronDesktopStoreBridge) {
    this.bridge = bridge;
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeChain.then(fn, fn);
    this.writeChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private async readChats(): Promise<ChatsPayload> {
    const raw = await this.bridge.storeRead<unknown>("chats.json", {
      conversations: [],
      messages: [],
    });
    if (Array.isArray(raw)) {
      return { conversations: raw as Conversation[], messages: [] };
    }
    const obj = (raw ?? {}) as Partial<ChatsPayload>;
    return {
      conversations: Array.isArray(obj.conversations) ? obj.conversations : [],
      messages: Array.isArray(obj.messages) ? obj.messages : [],
    };
  }

  private async readUsage(): Promise<UsagePayload> {
    const raw = await this.bridge.storeRead<unknown>("usage.json", {
      events: [],
      limits: [],
    });
    if (Array.isArray(raw)) {
      return { events: raw as UsageEvent[], limits: [] };
    }
    const obj = (raw ?? {}) as Partial<UsagePayload>;
    return {
      events: Array.isArray(obj.events) ? obj.events : [],
      limits: Array.isArray(obj.limits) ? obj.limits : [],
    };
  }

  async listConversations(): Promise<Conversation[]> {
    const data = await this.readChats();
    return [...data.conversations].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );
  }

  saveConversation(conversation: Conversation): Promise<void> {
    return this.runSerialized(async () => {
      const data = await this.readChats();
      const conversations = [
        conversation,
        ...data.conversations.filter((c) => c.id !== conversation.id),
      ];
      await this.bridge.storeWrite("chats.json", { ...data, conversations });
    });
  }

  deleteConversation(id: string): Promise<void> {
    return this.runSerialized(async () => {
      const data = await this.readChats();
      await this.bridge.storeWrite("chats.json", {
        conversations: data.conversations.filter((c) => c.id !== id),
        messages: data.messages.filter((m) => m.conversationId !== id),
      });
    });
  }

  async listMessages(conversationId: string): Promise<NeutralMessage[]> {
    const data = await this.readChats();
    return data.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  saveMessage(message: NeutralMessage): Promise<void> {
    return this.runSerialized(async () => {
      const data = await this.readChats();
      const idx = data.messages.findIndex((m) => m.id === message.id);
      const messages =
        idx >= 0
          ? data.messages.map((m) => (m.id === message.id ? message : m))
          : [...data.messages, message];
      await this.bridge.storeWrite("chats.json", { ...data, messages });
    });
  }

  async listConnections(): Promise<ProviderConnection[]> {
    const raw = await this.bridge.storeRead<unknown>("connections.json", []);
    return Array.isArray(raw) ? (raw as ProviderConnection[]) : [];
  }

  saveConnection(connection: ProviderConnection): Promise<void> {
    return this.runSerialized(async () => {
      const all = await this.listConnections();
      const idx = all.findIndex((c) => c.id === connection.id);
      const next =
        idx >= 0 ? all.map((c) => (c.id === connection.id ? connection : c)) : [...all, connection];
      await this.bridge.storeWrite("connections.json", next);
    });
  }

  deleteConnection(id: string): Promise<void> {
    return this.runSerialized(async () => {
      const all = await this.listConnections();
      await this.bridge.storeWrite(
        "connections.json",
        all.filter((c) => c.id !== id),
      );
    });
  }

  replaceConnections(connections: readonly ProviderConnection[]): Promise<void> {
    return this.runSerialized(async () => {
      await this.bridge.storeWrite("connections.json", [...connections]);
    });
  }

  recordUsageEvent(event: UsageEvent): Promise<void> {
    return this.runSerialized(async () => {
      const data = await this.readUsage();
      await this.bridge.storeWrite("usage.json", {
        ...data,
        events: [event, ...data.events],
      });
    });
  }

  async listUsageEvents(): Promise<UsageEvent[]> {
    const data = await this.readUsage();
    return [...data.events].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }

  clearUsageEvents(): Promise<void> {
    return this.runSerialized(async () => {
      const data = await this.readUsage();
      await this.bridge.storeWrite("usage.json", { ...data, events: [] });
    });
  }

  async listLocalAllowanceLimits(): Promise<LocalAllowanceLimit[]> {
    const data = await this.readUsage();
    return data.limits;
  }

  saveLocalAllowanceLimit(limit: LocalAllowanceLimit): Promise<void> {
    return this.runSerialized(async () => {
      const data = await this.readUsage();
      const limits = [...data.limits.filter((l) => l.connectionId !== limit.connectionId), limit];
      await this.bridge.storeWrite("usage.json", { ...data, limits });
    });
  }

  async loadSettings(): Promise<UserSettings | null> {
    return this.bridge.storeRead<UserSettings | null>("settings.json", null);
  }

  saveSettings(settings: UserSettings): Promise<void> {
    return this.runSerialized(async () => {
      await this.bridge.storeWrite("settings.json", settings);
    });
  }

  async loadProfile(): Promise<UserProfile | null> {
    return this.bridge.storeRead<UserProfile | null>("profile.json", null);
  }

  saveProfile(profile: UserProfile): Promise<void> {
    return this.runSerialized(async () => {
      await this.bridge.storeWrite("profile.json", profile);
    });
  }

  async loadAdminVault(): Promise<string | null> {
    return this.bridge.storeRead<string | null>("admin.vault.json", null);
  }

  saveAdminVault(payload: string): Promise<void> {
    return this.runSerialized(async () => {
      await this.bridge.storeWrite("admin.vault.json", payload);
    });
  }

  async loadMemoryWorkspace(): Promise<MemoryWorkspaceData> {
    if (this.bridge.loadMemory) {
      return this.bridge.loadMemory();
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

  saveMemoryWorkspace(data: MemoryWorkspaceData): Promise<void> {
    return this.runSerialized(async () => {
      if (this.bridge.saveMemory) {
        await this.bridge.saveMemory(data);
      }
    });
  }

  async createDatabaseBackup(reason = "manual"): Promise<string | null> {
    if (this.bridge.createSqliteBackup) {
      return this.bridge.createSqliteBackup(reason);
    }
    return null;
  }

  async getSqliteDiagnostics(): Promise<Record<string, unknown> | null> {
    if (this.bridge.getSqliteDiagnostics) {
      return this.bridge.getSqliteDiagnostics();
    }
    return null;
  }
}
