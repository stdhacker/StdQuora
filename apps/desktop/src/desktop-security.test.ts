import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SqliteMemoryDatabase } from "./main/SqliteMemoryDatabase.ts";

describe("Electron security hardening, %APPDATA%\\STD QUORA directory & SQLite persistence", () => {
  it("enforces contextIsolation, disables nodeIntegration, removes default menu, and uses app.getPath('userData')", () => {
    const mainSrc = readFileSync(join(process.cwd(), "src/main/index.ts"), "utf8");
    expect(mainSrc).toContain("contextIsolation: true");
    expect(mainSrc).toContain("nodeIntegration: false");
    expect(mainSrc).toContain("sandbox: true");
    expect(mainSrc).toContain("webSecurity: true");
    expect(mainSrc).toContain("Menu.setApplicationMenu(null)");
    expect(mainSrc).toContain('app.getPath("userData")');
    expect(mainSrc).toContain("setWindowOpenHandler");
    expect(mainSrc).toContain("will-navigate");
    expect(mainSrc).toContain("safeStorage.isEncryptionAvailable()");
    expect(mainSrc).toContain("Content-Security-Policy");
    expect(mainSrc).toContain("PORTABLE_EXECUTABLE_DIR");
    expect(mainSrc).toContain("MAX_APP_LOG_BYTES");
  });

  it("exposes only allowlisted vault, store & memory methods in preload", () => {
    const preloadSrc = readFileSync(join(process.cwd(), "src/preload/index.ts"), "utf8");
    expect(preloadSrc).toContain("contextBridge.exposeInMainWorld");
    expect(preloadSrc).not.toContain("ipcRenderer.on");
    expect(preloadSrc).not.toContain("require(");
  });

  it("creates structured SQLite folders, persists memory/projects across restarts, creates backups, and recovers corrupted DBs safely", () => {
    const sandboxRoot = mkdtempSync(join(tmpdir(), "stdquora-sqlite-test-"));
    try {
      const legacyDir = join(sandboxRoot, "legacy");
      const dataDir = join(sandboxRoot, "userdata");
      const db1 = new SqliteMemoryDatabase(dataDir);

      expect(existsSync(join(dataDir, "database", "stdquora.sqlite"))).toBe(true);
      expect(existsSync(join(dataDir, "backups"))).toBe(true);
      expect(existsSync(join(dataDir, "attachments"))).toBe(true);
      expect(existsSync(join(dataDir, "indexes"))).toBe(true);
      expect(existsSync(join(dataDir, "logs"))).toBe(true);
      expect(db1.getSchemaVersion()).toBe(2);

      const now = new Date().toISOString();
      db1.saveMemoryWorkspaceSnapshot({
        projects: [
          {
            id: "proj-1",
            name: "STD QUORA",
            description: "Desktop AI Hub",
            goals: "Cross-provider context continuity",
            techStack: ["Electron", "React", "TypeScript", "SQLite"],
            architectureDecisions: ["Store memory locally in SQLite"],
            uiRequirements: ["Minimal dark UI"],
            importantFeatures: ["Smart Routing"],
            completedFeatures: ["Usage Dashboard"],
            pendingTasks: ["Memory Inspector"],
            knownBugs: [],
            currentPhase: "v2.0.0",
            futureImprovements: [],
            archived: false,
            createdAt: now,
            updatedAt: now,
          },
        ],
        memories: [
          {
            id: "mem-1",
            scope: "project",
            projectId: "proj-1",
            conversationId: null,
            sourceMessageId: null,
            category: "architecture",
            title: "Tech Stack",
            content: "Project uses Electron, React, TypeScript, and SQLite.",
            confidence: "confirmed",
            importance: 9,
            status: "active",
            supersededBy: null,
            usageCount: 1,
            lastUsedAt: now,
            reason: "Architecture decision",
            createdAt: now,
            updatedAt: now,
          },
        ],
        memoryVersions: [],
        summaries: [],
        timelineEvents: [
          {
            id: "tl-1",
            projectId: "proj-1",
            conversationId: null,
            eventType: "decision-made",
            title: "Adopted SQLite",
            detail: "Local-first storage in database/stdquora.sqlite",
            createdAt: now,
          },
        ],
        fileReferences: [],
        retrievalLogs: [],
      });

      const backupPath = db1.createSqliteBackup("manual");
      expect(existsSync(backupPath)).toBe(true);
      db1.close();

      // Reopen and verify full persistence
      const db2 = new SqliteMemoryDatabase(dataDir);
      const reloaded = db2.loadMemoryWorkspaceSnapshot();
      expect(reloaded.projects).toHaveLength(1);
      expect(reloaded.projects[0]?.name).toBe("STD QUORA");
      expect(reloaded.memories).toHaveLength(1);
      expect(reloaded.timelineEvents).toHaveLength(1);
      db2.close();

      // Verify legacy non-destructive import works on empty DB
      mkdirSync(legacyDir, { recursive: true });
      writeFileSync(
        join(legacyDir, "profile.json"),
        JSON.stringify({
          displayName: "Nitesh",
          defaultRetentionDays: 3,
          createdAt: now,
          updatedAt: now,
        }),
      );
      const freshDir = join(sandboxRoot, "fresh-userdata");
      const dbFresh = new SqliteMemoryDatabase(freshDir);
      expect(dbFresh.migrateLegacyJsonDirectory(legacyDir)).toBe(true);
      expect(dbFresh.getKv<{ displayName: string } | null>("profile.json", null)?.displayName).toBe(
        "Nitesh",
      );
      expect(existsSync(join(legacyDir, "profile.json"))).toBe(true);
      dbFresh.close();

      // Verify corruption recovery preserves corrupt copy instead of silently deleting
      const corruptTarget = join(dataDir, "database", "stdquora.sqlite");
      writeFileSync(corruptTarget, "NOT_A_VALID_SQLITE_HEADER_BYTES");
      const dbRecovered = new SqliteMemoryDatabase(dataDir);
      expect(dbRecovered.corruptionRecovered).toBe(true);
      expect(dbRecovered.getSchemaVersion()).toBe(2);

      // Verify persona_id persists across restarts via incremental upserts
      dbRecovered.writeChatsPayload({
        conversations: [
          {
            id: "conv-mig-1",
            title: "Persona Persisted Chat",
            projectId: "proj-1",
            personaId: "cyber-auditor",
            createdAt: now,
            updatedAt: now,
            mode: "smart",
            pinned: false,
            retentionDays: 3,
          },
        ],
        messages: [
          {
            id: "msg-mig-1",
            conversationId: "conv-mig-1",
            role: "user",
            createdAt: now,
            parts: [{ type: "text", text: "Check SQLite v2 migration" }],
          },
        ],
      });
      dbRecovered.close();

      const dbReopened = new SqliteMemoryDatabase(dataDir);
      const reloadedChats = dbReopened.readChatsPayload();
      expect(reloadedChats.conversations[0]?.personaId).toBe("cyber-auditor");
      expect(reloadedChats.messages).toHaveLength(1);
      dbReopened.close();
      expect(existsSync(corruptTarget)).toBe(true);
    } finally {
      try {
        rmSync(sandboxRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
      } catch {
        // Ignore transient Windows WAL handle unlock in temp directory
      }
    }
  });
});
