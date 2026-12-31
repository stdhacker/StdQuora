/* global console */
import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import readline from "node:readline";

const ROOT = process.cwd();
const VAULT_FILE = join(ROOT, ".stdq-repo-vault.enc");
const PBKDF2_ITERATIONS = 310_000;

const LOCKED_STUBS = {
  "packages/ui/src/config/embeddedVault.ts": [
    "// Vault locked with scripts/repo-vault.mjs. Unlock with STDQ_REPO_KEY before release builds.",
    "export const EMBEDDED_ENCRYPTED_VAULT_JSON: string | null = null;",
    "",
  ].join("\n"),
  "packages/core/src/router.ts": [
    'import type { ProviderAdapter, ProviderErrorCategory } from "@std-quora/providers";',
    'import type { AiMode, ModelInfo, NeutralMessage, ProviderConnection } from "@std-quora/shared";',
    "",
    'export type QualityPriority = "balanced" | "quality" | "speed";',
    "",
    "export interface RoutingCandidate {",
    "  model: ModelInfo;",
    "  connection: ProviderConnection;",
    "  reason: string;",
    "}",
    "",
    "export interface RoutePlanResult {",
    "  candidates: RoutingCandidate[];",
    "  blockedReason?: string;",
    "}",
    "",
    "export interface RouteSelectionInput {",
    "  mode: AiMode;",
    "  messages: readonly NeutralMessage[];",
    "  models: readonly ModelInfo[];",
    "  connections: readonly ProviderConnection[];",
    "  manualModelId?: string | null;",
    "  allowManualFallback?: boolean;",
    "  qualityPriority?: QualityPriority;",
    "  availableProviderIds?: ReadonlySet<string>;",
    "  smartRoutingEnabled?: boolean;",
    "  automaticFailover?: boolean;",
    "  preferredProviders?: readonly string[];",
    "  providerPriority?: Record<string, number>;",
    "  excludedModelIds?: readonly string[];",
    "  excludedConnectionIds?: readonly string[];",
    "}",
    "",
    "export interface RoutedExecutionInput {",
    "  mode: AiMode;",
    "  messages: readonly NeutralMessage[];",
    "  models: readonly ModelInfo[];",
    "  connections: readonly ProviderConnection[];",
    "  adapters: ReadonlyMap<string, ProviderAdapter>;",
    "  getSecret: (referenceId: string) => Promise<string | null>;",
    "  manualModelId?: string | null;",
    "  allowManualFallback?: boolean;",
    "  qualityPriority?: QualityPriority;",
    "  smartRoutingEnabled?: boolean;",
    "  automaticFailover?: boolean;",
    "  preferredProviders?: readonly string[];",
    "  providerPriority?: Record<string, number>;",
    "  excludedModelIds?: readonly string[];",
    "  excludedConnectionIds?: readonly string[];",
    "  requestTimeoutMs?: number;",
    "  signal?: AbortSignal;",
    "  maxOutageRetries?: number;",
    "  baseBackoffMs?: number;",
    "  resolveMessagesForModel?: (model: ModelInfo) => readonly NeutralMessage[];",
    "  onConnectionHealthChange?: (",
    "    connectionId: string,",
    '    status: ProviderConnection["status"],',
    "    errorMessage: string,",
    "  ) => void;",
    "  onAttemptStart?: (",
    "    candidate: RoutingCandidate,",
    "    isFallback: boolean,",
    "    fallbackReason: string | null,",
    "  ) => void;",
    "}",
    "",
    "export type RoutedStreamEvent =",
    "  | {",
    '      type: "route-selected";',
    "      candidate: RoutingCandidate;",
    "      fallbackOccurred: boolean;",
    "      fallbackReason: string | null;",
    "    }",
    "  | {",
    '      type: "text-delta";',
    "      textDelta: string;",
    "    }",
    "  | {",
    '      type: "done";',
    "      candidate: RoutingCandidate;",
    "      fallbackOccurred: boolean;",
    "      fallbackReason: string | null;",
    "      retryCount: number;",
    "      promptTokens?: number;",
    "      completionTokens?: number;",
    "      totalTokens?: number;",
    "    }",
    "  | {",
    '      type: "error";',
    "      errorCategory: ProviderErrorCategory;",
    "      errorMessage: string;",
    "      candidate?: RoutingCandidate;",
    "      fallbackOccurred: boolean;",
    "      fallbackReason: string | null;",
    "      retryCount: number;",
    "    };",
    "",
    "const LOCKED_MSG =",
    '  "STD QUORA routing module is locked. Run `node scripts/repo-vault.mjs unlock` with STDQ_REPO_KEY.";',
    "",
    "export function applyLowTokenSaverHistory(messages: readonly NeutralMessage[]): NeutralMessage[] {",
    "  return [...messages];",
    "}",
    "",
    "export function buildRoutePlan(_input: RouteSelectionInput): RoutePlanResult {",
    "  return { candidates: [], blockedReason: LOCKED_MSG };",
    "}",
    "",
    "export async function* executeRoutedStream(",
    "  _input: RoutedExecutionInput,",
    "): AsyncIterable<RoutedStreamEvent> {",
    "  yield {",
    '    type: "error",',
    '    errorCategory: "auth-failed",',
    "    errorMessage: LOCKED_MSG,",
    "    fallbackOccurred: false,",
    "    fallbackReason: null,",
    "    retryCount: 0,",
    "  };",
    "}",
    "",
  ].join("\n"),
};

const PROTECTED_PATHS = Object.keys(LOCKED_STUBS);

function parseArgKey(args) {
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--key" && args[i + 1]) return args[i + 1];
    if (args[i].startsWith("--key=")) return args[i].slice(6);
  }
  return "";
}

async function resolvePassphrase(args) {
  const fromFlag = parseArgKey(args);
  if (fromFlag) return fromFlag;
  const fromEnv = process.env.STDQ_REPO_KEY?.trim();
  if (fromEnv) return fromEnv;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question("Enter repository vault key: ", (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function deriveKey(passphrase, salt) {
  return pbkdf2Sync(passphrase, salt, PBKDF2_ITERATIONS, 32, "sha256");
}

function isFileLocked(relPath) {
  const fullPath = join(ROOT, relPath);
  if (!existsSync(fullPath)) return true;
  const content = readFileSync(fullPath, "utf8");
  return content.trim() === LOCKED_STUBS[relPath].trim();
}

function getStatus() {
  const vaultExists = existsSync(VAULT_FILE);
  const lockedCount = PROTECTED_PATHS.filter((p) => isFileLocked(p)).length;
  return {
    vaultExists,
    allLocked: lockedCount === PROTECTED_PATHS.length,
    anyLocked: lockedCount > 0,
    lockedCount,
    total: PROTECTED_PATHS.length,
  };
}

function encryptFiles(passphrase) {
  const status = getStatus();
  if (status.allLocked && existsSync(VAULT_FILE)) {
    throw new Error(
      "Protected files are already locked stubs. Refusing to overwrite .stdq-repo-vault.enc.",
    );
  }

  const files = {};
  for (const relPath of PROTECTED_PATHS) {
    const fullPath = join(ROOT, relPath);
    if (!existsSync(fullPath)) {
      throw new Error(`Missing protected file: ${relPath}`);
    }
    files[relPath] = readFileSync(fullPath, "utf8");
  }

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(passphrase, salt);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const payload = JSON.stringify({
    version: 1,
    createdAt: new Date().toISOString(),
    files,
  });
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const envelope = {
    format: "stdq-repo-vault-v1",
    kdf: "pbkdf2-sha256",
    iterations: PBKDF2_ITERATIONS,
    cipher: "aes-256-gcm",
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  };

  writeFileSync(VAULT_FILE, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");

  for (const relPath of PROTECTED_PATHS) {
    writeFileSync(join(ROOT, relPath), LOCKED_STUBS[relPath], "utf8");
  }

  console.log(`Locked ${PROTECTED_PATHS.length} protected files into .stdq-repo-vault.enc safely.`);
}

function decryptFiles(passphrase) {
  if (!existsSync(VAULT_FILE)) {
    throw new Error(".stdq-repo-vault.enc not found in repository root.");
  }

  const envelope = JSON.parse(readFileSync(VAULT_FILE, "utf8"));
  if (envelope.format !== "stdq-repo-vault-v1") {
    throw new Error("Unsupported repo vault format.");
  }

  const salt = Buffer.from(envelope.salt, "base64");
  const iv = Buffer.from(envelope.iv, "base64");
  const authTag = Buffer.from(envelope.authTag, "base64");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64");
  const key = pbkdf2Sync(
    passphrase,
    salt,
    Number(envelope.iterations) || PBKDF2_ITERATIONS,
    32,
    "sha256",
  );

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  let decoded;
  try {
    decoded = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Invalid repository vault key or corrupted .stdq-repo-vault.enc.");
  }

  const parsed = JSON.parse(decoded);
  const files = parsed.files ?? {};
  for (const [relPath, content] of Object.entries(files)) {
    if (!PROTECTED_PATHS.includes(relPath)) continue;
    writeFileSync(join(ROOT, relPath), String(content), "utf8");
  }

  console.log(`Unlocked ${Object.keys(files).length} protected files from .stdq-repo-vault.enc.`);
}

async function main() {
  const [command = "status", ...rest] = process.argv.slice(2);
  if (command === "status") {
    const s = getStatus();
    console.log(
      `Vault archive: ${s.vaultExists ? "present" : "missing"} | Protected files locked: ${s.lockedCount}/${s.total}`,
    );
    return;
  }

  if (command !== "lock" && command !== "unlock") {
    console.error("Usage: node scripts/repo-vault.mjs <status|lock|unlock>");
    process.exit(1);
  }

  const passphrase = await resolvePassphrase(rest);
  if (!passphrase) {
    console.error("Error: STDQ_REPO_KEY or vault passphrase is required.");
    process.exit(1);
  }

  if (command === "lock") {
    encryptFiles(passphrase);
  } else {
    decryptFiles(passphrase);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
