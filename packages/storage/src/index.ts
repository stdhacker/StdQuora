import type {
  ContextRetrievalLog,
  Conversation,
  ConversationSummary,
  LocalAllowanceLimit,
  MemoryRecord,
  MemoryVersion,
  NeutralMessage,
  ProjectFileReference,
  ProjectTimelineEvent,
  ProjectWorkspace,
  ProviderConnection,
  UsageEvent,
  UserProfile,
  UserSettings,
} from "@std-quora/shared";

export interface MemoryWorkspaceData {
  projects: ProjectWorkspace[];
  memories: MemoryRecord[];
  memoryVersions: MemoryVersion[];
  summaries: ConversationSummary[];
  timelineEvents: ProjectTimelineEvent[];
  fileReferences: ProjectFileReference[];
  retrievalLogs: ContextRetrievalLog[];
}

/**
 * Platform-backed secure credential storage interface.
 * Implementations:
 * - Desktop (Electron): safeStorage (Windows DPAPI) in main process
 * - Android (Capacitor): Android Keystore AES-256-GCM plugin
 * - Web (Browser): Disclosed IndexedDB fallback (no hardware vault in browser)
 */
export interface CredentialVault {
  readonly kind: "electron-safe-storage" | "capacitor-keystore" | "browser-indexeddb" | "memory";
  readonly hardwareBacked: boolean;
  setSecret(referenceId: string, secret: string): Promise<void>;
  getSecret(referenceId: string): Promise<string | null>;
  deleteSecret(referenceId: string): Promise<void>;
}

export interface WorkspaceStore {
  listConversations(): Promise<Conversation[]>;
  saveConversation(conversation: Conversation): Promise<void>;
  deleteConversation(id: string): Promise<void>;
  listMessages(conversationId: string): Promise<NeutralMessage[]>;
  saveMessage(message: NeutralMessage): Promise<void>;
  listConnections(): Promise<ProviderConnection[]>;
  saveConnection(connection: ProviderConnection): Promise<void>;
  deleteConnection(id: string): Promise<void>;
  replaceConnections?(connections: readonly ProviderConnection[]): Promise<void>;
  recordUsageEvent(event: UsageEvent): Promise<void>;
  listUsageEvents(): Promise<UsageEvent[]>;
  clearUsageEvents(): Promise<void>;
  listLocalAllowanceLimits(): Promise<LocalAllowanceLimit[]>;
  saveLocalAllowanceLimit(limit: LocalAllowanceLimit): Promise<void>;
  loadSettings?(): Promise<UserSettings | null>;
  saveSettings?(settings: UserSettings): Promise<void>;
  loadProfile?(): Promise<UserProfile | null>;
  saveProfile?(profile: UserProfile): Promise<void>;
  loadAdminVault?(): Promise<string | null>;
  saveAdminVault?(payload: string): Promise<void>;
  loadMemoryWorkspace?(): Promise<MemoryWorkspaceData>;
  saveMemoryWorkspace?(data: MemoryWorkspaceData): Promise<void>;
  createDatabaseBackup?(reason?: string): Promise<string | null>;
  getSqliteDiagnostics?(): Promise<Record<string, unknown> | null>;
}

export class InMemoryCredentialVault implements CredentialVault {
  public readonly kind = "memory" as const;
  public readonly hardwareBacked = false;
  private readonly secrets = new Map<string, string>();

  async setSecret(referenceId: string, secret: string): Promise<void> {
    this.secrets.set(referenceId, secret);
  }

  async getSecret(referenceId: string): Promise<string | null> {
    return this.secrets.get(referenceId) ?? null;
  }

  async deleteSecret(referenceId: string): Promise<void> {
    this.secrets.delete(referenceId);
  }
}

export class InMemoryWorkspaceStore implements WorkspaceStore {
  private readonly conversations = new Map<string, Conversation>();
  private readonly messages = new Map<string, NeutralMessage>();
  private readonly connections = new Map<string, ProviderConnection>();
  private readonly usageEvents: UsageEvent[] = [];
  private readonly localLimits = new Map<string, LocalAllowanceLimit>();
  private settings: UserSettings | null = null;
  private profile: UserProfile | null = null;
  private adminVault: string | null = null;
  private memoryWorkspace: MemoryWorkspaceData = {
    projects: [],
    memories: [],
    memoryVersions: [],
    summaries: [],
    timelineEvents: [],
    fileReferences: [],
    retrievalLogs: [],
  };

  async listConversations(): Promise<Conversation[]> {
    return Array.from(this.conversations.values());
  }

  async saveConversation(conversation: Conversation): Promise<void> {
    this.conversations.set(conversation.id, conversation);
  }

  async deleteConversation(id: string): Promise<void> {
    this.conversations.delete(id);
    for (const [msgId, msg] of this.messages.entries()) {
      if (msg.conversationId === id) {
        this.messages.delete(msgId);
      }
    }
  }

  async listMessages(conversationId: string): Promise<NeutralMessage[]> {
    return Array.from(this.messages.values()).filter((m) => m.conversationId === conversationId);
  }

  async saveMessage(message: NeutralMessage): Promise<void> {
    this.messages.set(message.id, message);
  }

  async listConnections(): Promise<ProviderConnection[]> {
    return Array.from(this.connections.values());
  }

  async saveConnection(connection: ProviderConnection): Promise<void> {
    this.connections.set(connection.id, connection);
  }

  async deleteConnection(id: string): Promise<void> {
    this.connections.delete(id);
  }

  async replaceConnections(connections: readonly ProviderConnection[]): Promise<void> {
    this.connections.clear();
    for (const c of connections) {
      this.connections.set(c.id, c);
    }
  }

  async recordUsageEvent(event: UsageEvent): Promise<void> {
    this.usageEvents.unshift(event);
  }

  async listUsageEvents(): Promise<UsageEvent[]> {
    return [...this.usageEvents];
  }

  async clearUsageEvents(): Promise<void> {
    this.usageEvents.length = 0;
  }

  async listLocalAllowanceLimits(): Promise<LocalAllowanceLimit[]> {
    return Array.from(this.localLimits.values());
  }

  async saveLocalAllowanceLimit(limit: LocalAllowanceLimit): Promise<void> {
    this.localLimits.set(limit.connectionId, limit);
  }

  async loadSettings(): Promise<UserSettings | null> {
    return this.settings;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    this.settings = settings;
  }

  async loadProfile(): Promise<UserProfile | null> {
    return this.profile;
  }

  async saveProfile(profile: UserProfile): Promise<void> {
    this.profile = profile;
  }

  async loadAdminVault(): Promise<string | null> {
    return this.adminVault;
  }

  async saveAdminVault(payload: string): Promise<void> {
    this.adminVault = payload;
  }

  async loadMemoryWorkspace(): Promise<MemoryWorkspaceData> {
    return this.memoryWorkspace;
  }

  async saveMemoryWorkspace(data: MemoryWorkspaceData): Promise<void> {
    this.memoryWorkspace = data;
  }
}

export { BrowserIndexedDbVault } from "./browser/BrowserIndexedDbVault.ts";
export { BrowserWorkspaceStore } from "./browser/BrowserWorkspaceStore.ts";
export {
  ElectronCredentialVault,
  type ElectronDesktopVaultBridge,
} from "./desktop/ElectronCredentialVault.ts";
export {
  ElectronWorkspaceStore,
  type ElectronDesktopStoreBridge,
} from "./desktop/ElectronWorkspaceStore.ts";
export {
  CapacitorCredentialVault,
  type CapacitorSecureStorageLike,
} from "./mobile/CapacitorCredentialVault.ts";
