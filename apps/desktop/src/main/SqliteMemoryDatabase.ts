import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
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

export interface SqliteDirectoryPaths {
  rootDir: string;
  databaseDir: string;
  dbPath: string;
  backupsDir: string;
  attachmentsDir: string;
  indexesDir: string;
  logsDir: string;
}

export interface MemoryWorkspaceSnapshot {
  projects: ProjectWorkspace[];
  memories: MemoryRecord[];
  memoryVersions: MemoryVersion[];
  summaries: ConversationSummary[];
  timelineEvents: ProjectTimelineEvent[];
  fileReferences: ProjectFileReference[];
  retrievalLogs: ContextRetrievalLog[];
}

export interface SqliteDiagnosticsInfo {
  dbPath: string;
  dbSizeBytes: number;
  integrityStatus: string;
  corruptionRecovered: boolean;
  schemaVersion: number;
  counts: Record<string, number>;
  paths: SqliteDirectoryPaths;
  backupFiles: string[];
}

const SCHEMA_MIGRATIONS: Array<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: "initial_memory_and_workspace_schema",
    sql: `
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        goals TEXT NOT NULL DEFAULT '',
        tech_stack_json TEXT NOT NULL DEFAULT '[]',
        architecture_decisions_json TEXT NOT NULL DEFAULT '[]',
        ui_requirements_json TEXT NOT NULL DEFAULT '[]',
        important_features_json TEXT NOT NULL DEFAULT '[]',
        completed_features_json TEXT NOT NULL DEFAULT '[]',
        pending_tasks_json TEXT NOT NULL DEFAULT '[]',
        known_bugs_json TEXT NOT NULL DEFAULT '[]',
        current_phase TEXT NOT NULL DEFAULT 'Active',
        future_improvements_json TEXT NOT NULL DEFAULT '[]',
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        project_id TEXT,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        mode TEXT NOT NULL,
        selected_provider_id TEXT,
        selected_model_id TEXT,
        pinned INTEGER NOT NULL DEFAULT 0,
        retention_days INTEGER
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        provider_id TEXT,
        model_id TEXT,
        connection_label TEXT,
        parts_json TEXT NOT NULL,
        routing_reason TEXT,
        fallback_reason TEXT,
        usage_event_id TEXT,
        regenerated_from_message_id TEXT,
        retrieved_memory_ids_json TEXT,
        context_tokens_used INTEGER,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS conversation_summaries (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        project_id TEXT,
        summary_level TEXT NOT NULL DEFAULT 'full',
        summary_text TEXT NOT NULL,
        decisions_json TEXT NOT NULL DEFAULT '[]',
        open_questions_json TEXT NOT NULL DEFAULT '[]',
        corrections_json TEXT NOT NULL DEFAULT '[]',
        last_message_id TEXT,
        covered_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL,
        project_id TEXT,
        conversation_id TEXT,
        source_message_id TEXT,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        confidence TEXT NOT NULL,
        importance REAL NOT NULL DEFAULT 5,
        status TEXT NOT NULL DEFAULT 'active',
        superseded_by TEXT,
        usage_count INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT,
        reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memory_versions (
        id TEXT PRIMARY KEY,
        memory_id TEXT NOT NULL,
        previous_content TEXT NOT NULL,
        new_content TEXT NOT NULL,
        change_reason TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS project_timeline (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        conversation_id TEXT,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS project_file_references (
        id TEXT PRIMARY KEY,
        project_id TEXT,
        conversation_id TEXT,
        file_name TEXT NOT NULL,
        file_path TEXT,
        mime_type TEXT NOT NULL DEFAULT 'text/plain',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        content_hash TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        excerpt TEXT NOT NULL DEFAULT '',
        indexed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS context_retrieval_logs (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        message_id TEXT,
        provider_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        retrieved_memory_ids_json TEXT NOT NULL DEFAULT '[]',
        retrieved_file_ids_json TEXT NOT NULL DEFAULT '[]',
        included_summary INTEGER NOT NULL DEFAULT 0,
        token_budget INTEGER NOT NULL DEFAULT 1800,
        tokens_used INTEGER NOT NULL DEFAULT 0,
        diagnostics_note TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS connections (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS usage_events (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        provider_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_limits (
        connection_id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS attachments_meta (
        id TEXT PRIMARY KEY,
        conversation_id TEXT,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        local_path TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_memories_scope_proj ON memories(scope, project_id, status);
      CREATE INDEX IF NOT EXISTS idx_timeline_proj ON project_timeline(project_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_files_proj ON project_file_references(project_id, indexed_at);
      CREATE INDEX IF NOT EXISTS idx_rlog_conv ON context_retrieval_logs(conversation_id, created_at);
    `,
  },
  {
    version: 2,
    name: "add_conversation_persona_column",
    sql: `
      CREATE INDEX IF NOT EXISTS idx_convs_updated ON conversations(updated_at DESC);
    `,
  },
];

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SqliteMemoryDatabase {
  public readonly paths: SqliteDirectoryPaths;
  private db: DatabaseSync;
  private inTransaction = false;
  public corruptionRecovered = false;
  public integrityStatus = "ok";

  constructor(rootDir: string) {
    const databaseDir = join(rootDir, "database");
    const backupsDir = join(rootDir, "backups");
    const attachmentsDir = join(rootDir, "attachments");
    const indexesDir = join(rootDir, "indexes");
    const logsDir = join(rootDir, "logs");

    for (const d of [rootDir, databaseDir, backupsDir, attachmentsDir, indexesDir, logsDir]) {
      mkdirSync(d, { recursive: true });
    }

    this.paths = {
      rootDir,
      databaseDir,
      dbPath: join(databaseDir, "stdquora.sqlite"),
      backupsDir,
      attachmentsDir,
      indexesDir,
      logsDir,
    };

    this.db = this.openAndRecoverIfNeeded();
    this.runMigrations();
  }

  private openAndRecoverIfNeeded(): DatabaseSync {
    const db = new DatabaseSync(this.paths.dbPath);
    try {
      db.exec("PRAGMA busy_timeout = 5000;");
      const checkRow = db.prepare("PRAGMA quick_check;").get() as
        Record<string, unknown> | undefined;
      const checkVal = checkRow ? String(Object.values(checkRow)[0] ?? "ok") : "ok";
      this.integrityStatus = checkVal;
      if (checkVal.toLowerCase() !== "ok") {
        throw new Error(`SQLite quick_check failed: ${checkVal}`);
      }
      db.exec("PRAGMA journal_mode = WAL;");
      db.exec("PRAGMA synchronous = NORMAL;");
      db.exec("PRAGMA foreign_keys = ON;");
      return db;
    } catch {
      try {
        db.close();
      } catch {
        // Ignore
      }
      if (existsSync(this.paths.dbPath)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const corruptCopy = join(this.paths.databaseDir, `stdquora.corrupt-${stamp}.sqlite`);
        copyFileSync(this.paths.dbPath, corruptCopy);
        unlinkSync(this.paths.dbPath);
        for (const suffix of ["-wal", "-shm"]) {
          const sidecar = `${this.paths.dbPath}${suffix}`;
          if (existsSync(sidecar)) {
            try {
              unlinkSync(sidecar);
            } catch {
              // Ignore sidecar unlock delay
            }
          }
        }
      }
      this.corruptionRecovered = true;
      this.integrityStatus = "recovered-from-corrupt-copy";
      const fresh = new DatabaseSync(this.paths.dbPath);
      fresh.exec("PRAGMA journal_mode = WAL;");
      fresh.exec("PRAGMA synchronous = NORMAL;");
      fresh.exec("PRAGMA foreign_keys = ON;");
      return fresh;
    }
  }

  private runTransaction<T>(fn: () => T): T {
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      const res = fn();
      this.db.exec("COMMIT;");
      return res;
    } catch (err) {
      try {
        this.db.exec("ROLLBACK;");
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      this.inTransaction = false;
    }
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db.prepare("SELECT version FROM schema_migrations").all() as Array<{
      version: number;
    }>;
    const applied = new Set(appliedRows.map((r) => r.version));

    for (const mig of SCHEMA_MIGRATIONS) {
      if (applied.has(mig.version)) continue;
      this.runTransaction(() => {
        if (mig.version === 2) {
          const cols = this.db.prepare("PRAGMA table_info(conversations)").all() as Array<{
            name: string;
          }>;
          if (!cols.some((c) => c.name === "persona_id")) {
            this.db.exec("ALTER TABLE conversations ADD COLUMN persona_id TEXT;");
          }
        }
        this.db.exec(mig.sql);
        this.db
          .prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
          .run(mig.version, mig.name, new Date().toISOString());
      });
    }
  }

  public getSchemaVersion(): number {
    const row = this.db
      .prepare("SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations")
      .get() as { v: number } | undefined;
    return row?.v ?? 0;
  }

  /**
   * Non-destructively imports legacy JSON files (e.g. %USERPROFILE%\STDQUORA) on first run
   * if the SQLite database is currently empty. Never deletes existing source files.
   */
  public migrateLegacyJsonDirectory(legacyDir: string): boolean {
    if (!existsSync(legacyDir) || legacyDir === this.paths.rootDir) return false;
    const convCount = (
      this.db.prepare("SELECT COUNT(*) AS c FROM conversations").get() as { c: number }
    ).c;
    const connCount = (
      this.db.prepare("SELECT COUNT(*) AS c FROM connections").get() as { c: number }
    ).c;
    const kvCount = (this.db.prepare("SELECT COUNT(*) AS c FROM kv_store").get() as { c: number })
      .c;
    if (convCount > 0 || connCount > 0 || kvCount > 0) {
      return false;
    }

    const readLegacy = <T>(name: string, fallback: T): T => {
      const p = join(legacyDir, name);
      if (!existsSync(p)) return fallback;
      try {
        return JSON.parse(readFileSync(p, "utf8")) as T;
      } catch {
        return fallback;
      }
    };

    const legacyChats = readLegacy<{ conversations?: Conversation[]; messages?: NeutralMessage[] }>(
      "chats.json",
      {},
    );
    const legacyConns = readLegacy<ProviderConnection[]>("connections.json", []);
    const legacyUsage = readLegacy<{ events?: UsageEvent[]; limits?: LocalAllowanceLimit[] }>(
      "usage.json",
      {},
    );
    const legacySettings = readLegacy<UserSettings | null>("settings.json", null);
    const legacyProfile = readLegacy<UserProfile | null>("profile.json", null);

    this.runTransaction(() => {
      if (Array.isArray(legacyChats.conversations)) {
        this.writeChatsPayload({
          conversations: legacyChats.conversations,
          messages: Array.isArray(legacyChats.messages) ? legacyChats.messages : [],
        });
      }
      if (Array.isArray(legacyConns)) {
        this.writeConnections(legacyConns);
      }
      if (Array.isArray(legacyUsage.events) || Array.isArray(legacyUsage.limits)) {
        this.writeUsagePayload({
          events: Array.isArray(legacyUsage.events) ? legacyUsage.events : [],
          limits: Array.isArray(legacyUsage.limits) ? legacyUsage.limits : [],
        });
      }
      if (legacySettings) {
        this.setKv("settings.json", legacySettings);
      }
      if (legacyProfile) {
        this.setKv("profile.json", legacyProfile);
      }
    });

    // Copy encrypted vault cleanly without deleting original
    const oldVaultPath = join(legacyDir, "keys.vault.json");
    const newVaultPath = join(this.paths.rootDir, "keys.vault.json");
    if (existsSync(oldVaultPath) && !existsSync(newVaultPath)) {
      copyFileSync(oldVaultPath, newVaultPath);
    }

    return true;
  }

  // --- Key-Value settings/profile ---
  public getKv<T>(key: string, fallback: T): T {
    const row = this.db.prepare("SELECT value_json FROM kv_store WHERE key = ?").get(key) as
      { value_json: string } | undefined;
    if (!row) return fallback;
    return safeJsonParse<T>(row.value_json, fallback);
  }

  public setKv(key: string, value: unknown): void {
    this.db
      .prepare(
        `INSERT INTO kv_store (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      )
      .run(key, JSON.stringify(value), new Date().toISOString());
  }

  // --- Chats & Messages ---
  public readChatsPayload(): { conversations: Conversation[]; messages: NeutralMessage[] } {
    const convRows = this.db
      .prepare("SELECT * FROM conversations ORDER BY updated_at DESC")
      .all() as Array<Record<string, unknown>>;
    const msgRows = this.db
      .prepare("SELECT * FROM messages ORDER BY created_at ASC")
      .all() as Array<Record<string, unknown>>;

    const conversations: Conversation[] = convRows.map((r) => ({
      id: String(r.id),
      projectId: r.project_id ? String(r.project_id) : null,
      personaId: r.persona_id ? String(r.persona_id) : null,
      title: String(r.title),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      mode: String(r.mode) as Conversation["mode"],
      selectedProviderId: r.selected_provider_id ? String(r.selected_provider_id) : null,
      selectedModelId: r.selected_model_id ? String(r.selected_model_id) : null,
      pinned: Boolean(r.pinned),
      retentionDays: typeof r.retention_days === "number" ? r.retention_days : null,
    }));

    const messages: NeutralMessage[] = msgRows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      role: String(r.role) as NeutralMessage["role"],
      createdAt: String(r.created_at),
      parts: safeJsonParse(r.parts_json, [{ type: "text", text: "" }]),
      ...(r.provider_id ? { providerId: String(r.provider_id) } : {}),
      ...(r.model_id ? { modelId: String(r.model_id) } : {}),
      ...(r.connection_label ? { connectionLabel: String(r.connection_label) } : {}),
      ...(r.routing_reason ? { routingReason: String(r.routing_reason) } : {}),
      ...(r.fallback_reason ? { fallbackReason: String(r.fallback_reason) } : {}),
      ...(r.usage_event_id ? { usageEventId: String(r.usage_event_id) } : {}),
      ...(r.regenerated_from_message_id
        ? { regeneratedFromMessageId: String(r.regenerated_from_message_id) }
        : {}),
      ...(r.retrieved_memory_ids_json
        ? { retrievedMemoryIds: safeJsonParse<string[]>(r.retrieved_memory_ids_json, []) }
        : {}),
      ...(typeof r.context_tokens_used === "number"
        ? { contextTokensUsed: r.context_tokens_used }
        : {}),
    }));

    return { conversations, messages };
  }

  public writeChatsPayload(payload: {
    conversations: Conversation[];
    messages: NeutralMessage[];
  }): void {
    this.runTransaction(() => {
      const existingConvs = (
        this.db.prepare("SELECT id FROM conversations").all() as Array<{ id: string }>
      ).map((r) => r.id);
      const keepConvIds = new Set(payload.conversations.map((c) => c.id));
      const delConvStmt = this.db.prepare("DELETE FROM conversations WHERE id = ?");
      for (const oldId of existingConvs) {
        if (!keepConvIds.has(oldId)) delConvStmt.run(oldId);
      }

      const upsertConv = this.db.prepare(`
        INSERT INTO conversations
          (id, project_id, persona_id, title, created_at, updated_at, mode, selected_provider_id, selected_model_id, pinned, retention_days)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          project_id = excluded.project_id,
          persona_id = excluded.persona_id,
          title = excluded.title,
          updated_at = excluded.updated_at,
          mode = excluded.mode,
          selected_provider_id = excluded.selected_provider_id,
          selected_model_id = excluded.selected_model_id,
          pinned = excluded.pinned,
          retention_days = excluded.retention_days
      `);
      for (const c of payload.conversations) {
        upsertConv.run(
          c.id,
          c.projectId ?? null,
          c.personaId ?? null,
          c.title,
          c.createdAt,
          c.updatedAt,
          c.mode,
          c.selectedProviderId ?? null,
          c.selectedModelId ?? null,
          c.pinned ? 1 : 0,
          c.retentionDays === undefined ? 3 : c.retentionDays,
        );
      }

      const validMessages = payload.messages.filter((m) => keepConvIds.has(m.conversationId));
      const existingMsgs = (
        this.db.prepare("SELECT id FROM messages").all() as Array<{ id: string }>
      ).map((r) => r.id);
      const keepMsgIds = new Set(validMessages.map((m) => m.id));
      const delMsgStmt = this.db.prepare("DELETE FROM messages WHERE id = ?");
      for (const oldMsgId of existingMsgs) {
        if (!keepMsgIds.has(oldMsgId)) delMsgStmt.run(oldMsgId);
      }

      const upsertMsg = this.db.prepare(`
        INSERT INTO messages
          (id, conversation_id, role, created_at, provider_id, model_id, connection_label, parts_json, routing_reason, fallback_reason, usage_event_id, regenerated_from_message_id, retrieved_memory_ids_json, context_tokens_used)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          conversation_id = excluded.conversation_id,
          role = excluded.role,
          provider_id = excluded.provider_id,
          model_id = excluded.model_id,
          connection_label = excluded.connection_label,
          parts_json = excluded.parts_json,
          routing_reason = excluded.routing_reason,
          fallback_reason = excluded.fallback_reason,
          usage_event_id = excluded.usage_event_id,
          regenerated_from_message_id = excluded.regenerated_from_message_id,
          retrieved_memory_ids_json = excluded.retrieved_memory_ids_json,
          context_tokens_used = excluded.context_tokens_used
      `);
      for (const m of validMessages) {
        upsertMsg.run(
          m.id,
          m.conversationId,
          m.role,
          m.createdAt,
          m.providerId ?? null,
          m.modelId ?? null,
          m.connectionLabel ?? null,
          JSON.stringify(m.parts),
          m.routingReason ?? null,
          m.fallbackReason ?? null,
          m.usageEventId ?? null,
          m.regeneratedFromMessageId ?? null,
          m.retrievedMemoryIds ? JSON.stringify(m.retrievedMemoryIds) : null,
          m.contextTokensUsed ?? null,
        );
      }
    });
  }

  // --- Connections (metadata only; secrets remain strictly in OS safeStorage) ---
  public readConnections(): ProviderConnection[] {
    const rows = this.db.prepare("SELECT payload_json FROM connections").all() as Array<{
      payload_json: string;
    }>;
    return rows.map((r) => JSON.parse(r.payload_json) as ProviderConnection);
  }

  public writeConnections(connections: readonly ProviderConnection[]): void {
    this.runTransaction(() => {
      const existingIds = (
        this.db.prepare("SELECT id FROM connections").all() as Array<{ id: string }>
      ).map((r) => r.id);
      const keepIds = new Set(connections.map((c) => c.id));
      const delStmt = this.db.prepare("DELETE FROM connections WHERE id = ?");
      for (const oldId of existingIds) {
        if (!keepIds.has(oldId)) delStmt.run(oldId);
      }
      const upsert = this.db.prepare(`
        INSERT INTO connections (id, provider_id, payload_json) VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          provider_id = excluded.provider_id,
          payload_json = excluded.payload_json
      `);
      for (const c of connections) {
        upsert.run(c.id, c.providerId, JSON.stringify(c));
      }
    });
  }

  // --- Usage ---
  public readUsagePayload(): { events: UsageEvent[]; limits: LocalAllowanceLimit[] } {
    const evtRows = this.db
      .prepare("SELECT payload_json FROM usage_events ORDER BY timestamp DESC")
      .all() as Array<{ payload_json: string }>;
    const limRows = this.db.prepare("SELECT payload_json FROM local_limits").all() as Array<{
      payload_json: string;
    }>;
    return {
      events: evtRows.map((r) => JSON.parse(r.payload_json) as UsageEvent),
      limits: limRows.map((r) => JSON.parse(r.payload_json) as LocalAllowanceLimit),
    };
  }

  public writeUsagePayload(payload: { events: UsageEvent[]; limits: LocalAllowanceLimit[] }): void {
    this.runTransaction(() => {
      this.db.exec("DELETE FROM usage_events; DELETE FROM local_limits;");
      const insEvt = this.db.prepare(
        "INSERT INTO usage_events (id, timestamp, connection_id, provider_id, model_id, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
      );
      for (const e of payload.events) {
        insEvt.run(e.id, e.timestamp, e.connectionId, e.providerId, e.modelId, JSON.stringify(e));
      }
      const insLim = this.db.prepare(
        "INSERT INTO local_limits (connection_id, payload_json) VALUES (?, ?)",
      );
      for (const l of payload.limits) {
        insLim.run(l.connectionId, JSON.stringify(l));
      }
    });
  }

  // --- Provider-Independent Memory & Projects ---
  public loadMemoryWorkspaceSnapshot(): MemoryWorkspaceSnapshot {
    const projectRows = this.db
      .prepare("SELECT * FROM projects ORDER BY updated_at DESC")
      .all() as Array<Record<string, unknown>>;
    const projects: ProjectWorkspace[] = projectRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      description: String(r.description ?? ""),
      goals: String(r.goals ?? ""),
      techStack: safeJsonParse(r.tech_stack_json, []),
      architectureDecisions: safeJsonParse(r.architecture_decisions_json, []),
      uiRequirements: safeJsonParse(r.ui_requirements_json, []),
      importantFeatures: safeJsonParse(r.important_features_json, []),
      completedFeatures: safeJsonParse(r.completed_features_json, []),
      pendingTasks: safeJsonParse(r.pending_tasks_json, []),
      knownBugs: safeJsonParse(r.known_bugs_json, []),
      currentPhase: String(r.current_phase ?? "Active"),
      futureImprovements: safeJsonParse(r.future_improvements_json, []),
      archived: Boolean(r.archived),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));

    const memRows = this.db
      .prepare("SELECT * FROM memories ORDER BY updated_at DESC")
      .all() as Array<Record<string, unknown>>;
    const memories: MemoryRecord[] = memRows.map((r) => ({
      id: String(r.id),
      scope: String(r.scope) as MemoryRecord["scope"],
      projectId: r.project_id ? String(r.project_id) : null,
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      sourceMessageId: r.source_message_id ? String(r.source_message_id) : null,
      category: String(r.category) as MemoryRecord["category"],
      title: String(r.title),
      content: String(r.content),
      confidence: String(r.confidence) as MemoryRecord["confidence"],
      importance: Number(r.importance ?? 5),
      status: String(r.status) as MemoryRecord["status"],
      supersededBy: r.superseded_by ? String(r.superseded_by) : null,
      usageCount: Number(r.usage_count ?? 0),
      lastUsedAt: r.last_used_at ? String(r.last_used_at) : null,
      reason: String(r.reason ?? ""),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));

    const verRows = this.db
      .prepare("SELECT * FROM memory_versions ORDER BY created_at DESC")
      .all() as Array<Record<string, unknown>>;
    const memoryVersions: MemoryVersion[] = verRows.map((r) => ({
      id: String(r.id),
      memoryId: String(r.memory_id),
      previousContent: String(r.previous_content),
      newContent: String(r.new_content),
      changeReason: String(r.change_reason),
      createdAt: String(r.created_at),
    }));

    const sumRows = this.db
      .prepare("SELECT * FROM conversation_summaries ORDER BY updated_at DESC")
      .all() as Array<Record<string, unknown>>;
    const summaries: ConversationSummary[] = sumRows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      projectId: r.project_id ? String(r.project_id) : null,
      summaryLevel: String(r.summary_level) as ConversationSummary["summaryLevel"],
      summaryText: String(r.summary_text),
      decisions: safeJsonParse(r.decisions_json, []),
      openQuestions: safeJsonParse(r.open_questions_json, []),
      corrections: safeJsonParse(r.corrections_json, []),
      lastMessageId: r.last_message_id ? String(r.last_message_id) : null,
      coveredCount: Number(r.covered_count ?? 0),
      updatedAt: String(r.updated_at),
    }));

    const tlRows = this.db
      .prepare("SELECT * FROM project_timeline ORDER BY created_at DESC")
      .all() as Array<Record<string, unknown>>;
    const timelineEvents: ProjectTimelineEvent[] = tlRows.map((r) => ({
      id: String(r.id),
      projectId: String(r.project_id),
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      eventType: String(r.event_type) as ProjectTimelineEvent["eventType"],
      title: String(r.title),
      detail: String(r.detail ?? ""),
      createdAt: String(r.created_at),
    }));

    const fileRows = this.db
      .prepare("SELECT * FROM project_file_references ORDER BY indexed_at DESC")
      .all() as Array<Record<string, unknown>>;
    const fileReferences: ProjectFileReference[] = fileRows.map((r) => ({
      id: String(r.id),
      projectId: r.project_id ? String(r.project_id) : null,
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      fileName: String(r.file_name),
      filePath: r.file_path ? String(r.file_path) : null,
      mimeType: String(r.mime_type ?? "text/plain"),
      sizeBytes: Number(r.size_bytes ?? 0),
      contentHash: String(r.content_hash),
      summary: String(r.summary ?? ""),
      excerpt: String(r.excerpt ?? ""),
      indexedAt: String(r.indexed_at),
    }));

    const logRows = this.db
      .prepare("SELECT * FROM context_retrieval_logs ORDER BY created_at DESC LIMIT 200")
      .all() as Array<Record<string, unknown>>;
    const retrievalLogs: ContextRetrievalLog[] = logRows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      messageId: r.message_id ? String(r.message_id) : null,
      providerId: String(r.provider_id),
      modelId: String(r.model_id),
      retrievedMemoryIds: safeJsonParse(r.retrieved_memory_ids_json, []),
      retrievedFileIds: safeJsonParse(r.retrieved_file_ids_json, []),
      includedSummary: Boolean(r.included_summary),
      tokenBudget: Number(r.token_budget ?? 1800),
      tokensUsed: Number(r.tokens_used ?? 0),
      diagnosticsNote: r.diagnostics_note ? String(r.diagnostics_note) : null,
      createdAt: String(r.created_at),
    }));

    return {
      projects,
      memories,
      memoryVersions,
      summaries,
      timelineEvents,
      fileReferences,
      retrievalLogs,
    };
  }

  public saveMemoryWorkspaceSnapshot(snapshot: MemoryWorkspaceSnapshot): void {
    this.runTransaction(() => {
      this.db.exec(`
        DELETE FROM projects;
        DELETE FROM memories;
        DELETE FROM memory_versions;
        DELETE FROM conversation_summaries;
        DELETE FROM project_timeline;
        DELETE FROM project_file_references;
        DELETE FROM context_retrieval_logs;
      `);

      const insProj = this.db.prepare(`
        INSERT INTO projects (
          id, name, description, goals, tech_stack_json, architecture_decisions_json,
          ui_requirements_json, important_features_json, completed_features_json,
          pending_tasks_json, known_bugs_json, current_phase, future_improvements_json,
          archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of snapshot.projects) {
        insProj.run(
          p.id,
          p.name,
          p.description,
          p.goals,
          JSON.stringify(p.techStack),
          JSON.stringify(p.architectureDecisions),
          JSON.stringify(p.uiRequirements),
          JSON.stringify(p.importantFeatures),
          JSON.stringify(p.completedFeatures),
          JSON.stringify(p.pendingTasks),
          JSON.stringify(p.knownBugs),
          p.currentPhase,
          JSON.stringify(p.futureImprovements),
          p.archived ? 1 : 0,
          p.createdAt,
          p.updatedAt,
        );
      }

      const insMem = this.db.prepare(`
        INSERT INTO memories (
          id, scope, project_id, conversation_id, source_message_id, category, title,
          content, confidence, importance, status, superseded_by, usage_count,
          last_used_at, reason, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of snapshot.memories) {
        insMem.run(
          m.id,
          m.scope,
          m.projectId ?? null,
          m.conversationId ?? null,
          m.sourceMessageId ?? null,
          m.category,
          m.title,
          m.content,
          m.confidence,
          m.importance,
          m.status,
          m.supersededBy ?? null,
          m.usageCount,
          m.lastUsedAt ?? null,
          m.reason,
          m.createdAt,
          m.updatedAt,
        );
      }

      const insVer = this.db.prepare(`
        INSERT INTO memory_versions (id, memory_id, previous_content, new_content, change_reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const v of snapshot.memoryVersions) {
        insVer.run(v.id, v.memoryId, v.previousContent, v.newContent, v.changeReason, v.createdAt);
      }

      const insSum = this.db.prepare(`
        INSERT INTO conversation_summaries (
          id, conversation_id, project_id, summary_level, summary_text,
          decisions_json, open_questions_json, corrections_json, last_message_id,
          covered_count, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const s of snapshot.summaries) {
        insSum.run(
          s.id,
          s.conversationId,
          s.projectId ?? null,
          s.summaryLevel,
          s.summaryText,
          JSON.stringify(s.decisions),
          JSON.stringify(s.openQuestions),
          JSON.stringify(s.corrections),
          s.lastMessageId ?? null,
          s.coveredCount,
          s.updatedAt,
        );
      }

      const insTl = this.db.prepare(`
        INSERT INTO project_timeline (id, project_id, conversation_id, event_type, title, detail, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const t of snapshot.timelineEvents) {
        insTl.run(
          t.id,
          t.projectId,
          t.conversationId ?? null,
          t.eventType,
          t.title,
          t.detail,
          t.createdAt,
        );
      }

      const insFile = this.db.prepare(`
        INSERT INTO project_file_references (
          id, project_id, conversation_id, file_name, file_path, mime_type,
          size_bytes, content_hash, summary, excerpt, indexed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const f of snapshot.fileReferences) {
        insFile.run(
          f.id,
          f.projectId ?? null,
          f.conversationId ?? null,
          f.fileName,
          f.filePath ?? null,
          f.mimeType,
          f.sizeBytes,
          f.contentHash,
          f.summary,
          f.excerpt,
          f.indexedAt,
        );
      }

      const insLog = this.db.prepare(`
        INSERT INTO context_retrieval_logs (
          id, conversation_id, message_id, provider_id, model_id,
          retrieved_memory_ids_json, retrieved_file_ids_json, included_summary,
          token_budget, tokens_used, diagnostics_note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const l of snapshot.retrievalLogs.slice(0, 200)) {
        insLog.run(
          l.id,
          l.conversationId,
          l.messageId ?? null,
          l.providerId,
          l.modelId,
          JSON.stringify(l.retrievedMemoryIds),
          JSON.stringify(l.retrievedFileIds),
          l.includedSummary ? 1 : 0,
          l.tokenBudget,
          l.tokensUsed,
          l.diagnosticsNote ?? null,
          l.createdAt,
        );
      }
    });

    // Maintain local keyword index summary inside indexes/
    try {
      const indexMeta = {
        updatedAt: new Date().toISOString(),
        projectCount: snapshot.projects.length,
        activeMemoryCount: snapshot.memories.filter((m) => m.status === "active").length,
        fileCount: snapshot.fileReferences.length,
      };
      writeFileSync(
        join(this.paths.indexesDir, "memory-index.json"),
        JSON.stringify(indexMeta, null, 2),
        "utf8",
      );
    } catch {
      // Non-fatal diagnostic index write
    }
  }

  /**
   * Saves a clean SQLite backup snapshot inside `backups/` (API keys are never stored in SQLite).
   */
  public createSqliteBackup(reason = "manual"): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const targetPath = join(this.paths.backupsDir, `stdquora-${reason}-${stamp}.sqlite`);
    // Flush WAL and write consistent standalone SQLite copy via VACUUM INTO
    const escapedPath = targetPath.replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${escapedPath}';`);

    // Prune older auto-backups beyond newest 5
    if (reason === "auto") {
      const autos = readdirSync(this.paths.backupsDir)
        .filter((f) => f.startsWith("stdquora-auto-") && f.endsWith(".sqlite"))
        .sort()
        .reverse();
      for (const stale of autos.slice(5)) {
        try {
          unlinkSync(join(this.paths.backupsDir, stale));
        } catch {
          // Ignore
        }
      }
    }
    return targetPath;
  }

  public getDiagnostics(): SqliteDiagnosticsInfo {
    const countOf = (table: string): number => {
      const row = this.db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number };
      return row?.c ?? 0;
    };
    const dbSizeBytes = existsSync(this.paths.dbPath) ? statSync(this.paths.dbPath).size : 0;
    const backupFiles = existsSync(this.paths.backupsDir)
      ? readdirSync(this.paths.backupsDir)
          .filter((f) => f.endsWith(".sqlite"))
          .sort()
          .reverse()
      : [];

    return {
      dbPath: this.paths.dbPath,
      dbSizeBytes,
      integrityStatus: this.integrityStatus,
      corruptionRecovered: this.corruptionRecovered,
      schemaVersion: this.getSchemaVersion(),
      counts: {
        projects: countOf("projects"),
        conversations: countOf("conversations"),
        messages: countOf("messages"),
        memories: countOf("memories"),
        summaries: countOf("conversation_summaries"),
        timelineEvents: countOf("project_timeline"),
        fileReferences: countOf("project_file_references"),
        retrievalLogs: countOf("context_retrieval_logs"),
        connections: countOf("connections"),
        usageEvents: countOf("usage_events"),
      },
      paths: this.paths,
      backupFiles,
    };
  }

  public close(): void {
    try {
      this.db.close();
    } catch {
      // Ignore
    }
  }
}
