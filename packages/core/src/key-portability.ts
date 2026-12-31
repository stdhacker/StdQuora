import { PROVIDER_REGISTRY } from "@std-quora/providers";

export interface ParsedImportKeyItem {
  id: string;
  providerId: string;
  label: string;
  projectLabel?: string;
  customBaseUrl?: string;
  rawKey: string;
  maskedSuffix: string;
  keyFingerprint: string;
  isDuplicate: boolean;
}

export interface KeyImportPreviewResult {
  items: ParsedImportKeyItem[];
  skippedDuplicates: number;
  unrecognizedLines: number;
  encryptedBackupDetected?: boolean;
}

export interface ExportableKeyEntry {
  providerId: string;
  label: string;
  projectLabel?: string;
  customBaseUrl?: string;
  rawKey: string;
  isDefault: boolean;
}

export interface EncryptedKeyBackupEnvelope {
  format: "std-quora-encrypted-keys";
  version: 1;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  createdAt: string;
}

function getCrypto(): Crypto {
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    return globalThis.crypto;
  }
  throw new Error("Web Crypto API is unavailable in this environment.");
}

export function maskApiKeySuffix(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "none";
  return `••••${trimmed.slice(-4)}`;
}

export async function computeKeyFingerprint(rawKey: string): Promise<string> {
  const trimmed = rawKey.trim();
  const data = new TextEncoder().encode(trimmed);
  const digest = await getCrypto().subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function detectProviderFromHint(hint?: string, rawKey?: string): string {
  const h = (hint ?? "").toLowerCase();
  for (const meta of PROVIDER_REGISTRY) {
    if (meta.id === h || meta.displayName.toLowerCase() === h) return meta.id;
    if (meta.envVarHints.some((env) => env.toLowerCase() === h)) return meta.id;
  }

  if (h.includes("gemini") || h.includes("google")) return "google-gemini";
  if (h.includes("groq")) return "groq";
  if (h.includes("openrouter")) return "openrouter";
  if (h.includes("mistral")) return "mistral";
  if (h.includes("freellm") || h.includes("freellam")) return "freellmapi";
  if (h.includes("anthropic") || h.includes("claude")) return "anthropic";
  if (h.includes("cerebras")) return "cerebras";
  if (h.includes("cohere")) return "cohere";
  if (h.includes("deepseek")) return "deepseek";
  if (h.includes("ollama")) return "ollama";
  if (h.includes("openai")) return "openai";

  const k = (rawKey ?? "").trim();
  if (k.startsWith("AIza")) return "google-gemini";
  if (k.startsWith("gsk_")) return "groq";
  if (k.startsWith("sk-or-")) return "openrouter";
  if (k.startsWith("sk-ant-")) return "anthropic";
  if (k.startsWith("csk-")) return "cerebras";
  if (k.startsWith("sk-")) return "openai";

  return "google-gemini";
}

function stripQuotes(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export async function parseKeyImportFile(
  content: string,
  filename: string,
  existingFingerprints: ReadonlySet<string>,
): Promise<KeyImportPreviewResult> {
  const rawCandidates: Array<{
    providerId: string;
    label: string;
    projectLabel?: string;
    customBaseUrl?: string;
    rawKey: string;
  }> = [];
  let unrecognizedLines = 0;

  const lowerName = filename.toLowerCase();
  const trimmedContent = content.trim();

  if (
    lowerName.endsWith(".json") ||
    trimmedContent.startsWith("{") ||
    trimmedContent.startsWith("[")
  ) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmedContent);
    } catch {
      return { items: [], skippedDuplicates: 0, unrecognizedLines: 1 };
    }

    if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
      const top = parsed as Record<string, unknown>;
      if (
        top.format === "std-quora-encrypted-keys" ||
        top.format === "std-quora-workspace-backup" ||
        ("ciphertextBase64" in top && "saltBase64" in top && "ivBase64" in top)
      ) {
        return {
          items: [],
          skippedDuplicates: 0,
          unrecognizedLines: 0,
          encryptedBackupDetected: true,
        };
      }
    }

    const IGNORED_META_FIELDS = new Set([
      "format",
      "version",
      "kdf",
      "iterations",
      "saltbase64",
      "ivbase64",
      "ciphertextbase64",
      "createdat",
      "exportedat",
    ]);

    const pushObjectRecord = (obj: Record<string, unknown>, fallbackName: string): void => {
      const rawKey = String(
        obj.apiKey ?? obj.key ?? obj.token ?? obj.secret ?? obj.value ?? "",
      ).trim();
      if (!rawKey) return;
      const hint = String(obj.providerId ?? obj.provider ?? obj.label ?? fallbackName);
      const providerId = detectProviderFromHint(hint, rawKey);
      rawCandidates.push({
        providerId,
        label: String(obj.label ?? `${providerId} imported`).trim(),
        projectLabel: obj.projectLabel ? String(obj.projectLabel).trim() : undefined,
        customBaseUrl:
          (obj.customBaseUrl ?? obj.baseUrl)
            ? String(obj.customBaseUrl ?? obj.baseUrl).trim()
            : undefined,
        rawKey,
      });
    };

    if (Array.isArray(parsed)) {
      parsed.forEach((item, idx) => {
        if (item && typeof item === "object") {
          pushObjectRecord(item as Record<string, unknown>, `Key ${idx + 1}`);
        } else if (typeof item === "string" && item.trim()) {
          const rawKey = item.trim();
          const providerId = detectProviderFromHint("", rawKey);
          rawCandidates.push({ providerId, label: `${providerId} #${idx + 1}`, rawKey });
        }
      });
    } else if (parsed && typeof parsed === "object") {
      const record = parsed as Record<string, unknown>;
      const nested = Array.isArray(record.keys)
        ? record.keys
        : Array.isArray(record.connections)
          ? record.connections
          : null;
      if (nested) {
        nested.forEach((item, idx) => {
          if (item && typeof item === "object") {
            pushObjectRecord(item as Record<string, unknown>, `Key ${idx + 1}`);
          }
        });
      } else {
        for (const [k, v] of Object.entries(record)) {
          if (IGNORED_META_FIELDS.has(k.toLowerCase())) continue;
          if (typeof v === "string" && v.trim()) {
            const rawKey = v.trim();
            const providerId = detectProviderFromHint(k, rawKey);
            rawCandidates.push({
              providerId,
              label: k,
              rawKey,
            });
          } else if (v && typeof v === "object") {
            pushObjectRecord(v as Record<string, unknown>, k);
          }
        }
      }
    }
  } else {
    // .env or .txt line parser
    const lines = content.split(/\r?\n/);
    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || line.startsWith("//")) return;

      const cleanLine = line.startsWith("export ") ? line.slice(7).trim() : line;
      const eqIdx = cleanLine.indexOf("=");
      const colonIdx = cleanLine.indexOf(":");

      if (eqIdx > 0) {
        const keyName = cleanLine.slice(0, eqIdx).trim();
        const rawKey = stripQuotes(cleanLine.slice(eqIdx + 1));
        if (!rawKey) {
          unrecognizedLines += 1;
          return;
        }
        const providerId = detectProviderFromHint(keyName, rawKey);
        rawCandidates.push({
          providerId,
          label: keyName,
          rawKey,
        });
      } else if (colonIdx > 0 && !cleanLine.startsWith("http")) {
        const keyName = cleanLine.slice(0, colonIdx).trim();
        const rawKey = stripQuotes(cleanLine.slice(colonIdx + 1));
        if (!rawKey) {
          unrecognizedLines += 1;
          return;
        }
        const providerId = detectProviderFromHint(keyName, rawKey);
        rawCandidates.push({
          providerId,
          label: keyName,
          rawKey,
        });
      } else if (!cleanLine.includes(" ") && cleanLine.length >= 12) {
        const providerId = detectProviderFromHint("", cleanLine);
        rawCandidates.push({
          providerId,
          label: `Imported line ${lineIdx + 1}`,
          rawKey: cleanLine,
        });
      } else {
        unrecognizedLines += 1;
      }
    });
  }

  const seenInBatch = new Set<string>();
  const items: ParsedImportKeyItem[] = [];
  let skippedDuplicates = 0;

  for (let i = 0; i < rawCandidates.length; i++) {
    const c = rawCandidates[i]!;
    const fingerprint = await computeKeyFingerprint(c.rawKey);
    const isDuplicate = existingFingerprints.has(fingerprint) || seenInBatch.has(fingerprint);
    seenInBatch.add(fingerprint);
    if (isDuplicate) {
      skippedDuplicates += 1;
    }
    items.push({
      id: `imp-${i}-${fingerprint.slice(0, 6)}`,
      providerId: c.providerId,
      label: c.label,
      projectLabel: c.projectLabel,
      customBaseUrl: c.customBaseUrl,
      rawKey: c.rawKey,
      maskedSuffix: maskApiKeySuffix(c.rawKey),
      keyFingerprint: fingerprint,
      isDuplicate,
    });
  }

  return { items, skippedDuplicates, unrecognizedLines };
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const cryptoApi = getCrypto();
  const baseKey = await cryptoApi.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return cryptoApi.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function exportEncryptedKeys(
  entries: readonly ExportableKeyEntry[],
  password: string,
): Promise<string> {
  if (password.trim().length < 6) {
    throw new Error("Export password must be at least 6 characters.");
  }

  const cryptoApi = getCrypto();
  const iterations = 210_000;
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKey(password, salt, iterations);

  const plaintext = new TextEncoder().encode(JSON.stringify({ entries }));
  const encryptedBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    plaintext,
  );

  const envelope: EncryptedKeyBackupEnvelope = {
    format: "std-quora-encrypted-keys",
    version: 1,
    kdf: "PBKDF2-SHA256",
    iterations,
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(new Uint8Array(encryptedBuffer)),
    createdAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function importEncryptedKeys(
  rawJson: string,
  password: string,
): Promise<ExportableKeyEntry[]> {
  if (!password) {
    throw new Error("Password is required to decrypt this backup file.");
  }

  let envelope: EncryptedKeyBackupEnvelope;
  try {
    envelope = JSON.parse(rawJson) as EncryptedKeyBackupEnvelope;
  } catch {
    throw new Error("Invalid encrypted backup JSON file.");
  }

  if (
    envelope.format !== "std-quora-encrypted-keys" ||
    envelope.version !== 1 ||
    !envelope.saltBase64 ||
    !envelope.ivBase64 ||
    !envelope.ciphertextBase64
  ) {
    throw new Error("Unsupported or corrupted STD QUORA encrypted key file.");
  }

  const cryptoApi = getCrypto();
  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);
  const aesKey = await deriveAesKey(password, salt, envelope.iterations || 210_000);

  let decrypted: ArrayBuffer;
  try {
    decrypted = await cryptoApi.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      aesKey,
      ciphertext as BufferSource,
    );
  } catch {
    throw new Error("Incorrect password or corrupted encrypted key file.");
  }

  const payload = JSON.parse(new TextDecoder().decode(decrypted)) as {
    entries?: ExportableKeyEntry[];
  };
  return Array.isArray(payload.entries) ? payload.entries : [];
}

export async function hashAdminPassword(
  password: string,
  existingSaltBase64?: string,
): Promise<{ saltBase64: string; hashBase64: string }> {
  if (password.trim().length < 4) {
    throw new Error("Admin password must be at least 4 characters.");
  }
  const cryptoApi = getCrypto();
  const salt = existingSaltBase64
    ? base64ToBytes(existingSaltBase64)
    : cryptoApi.getRandomValues(new Uint8Array(16));
  const keyMaterial = await cryptoApi.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: 210_000,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return {
    saltBase64: bytesToBase64(salt),
    hashBase64: bytesToBase64(new Uint8Array(bits)),
  };
}

export async function verifyAdminPassword(
  password: string,
  saltBase64: string,
  expectedHashBase64: string,
): Promise<boolean> {
  try {
    const derived = await hashAdminPassword(password, saltBase64);
    return derived.hashBase64 === expectedHashBase64;
  } catch {
    return false;
  }
}
