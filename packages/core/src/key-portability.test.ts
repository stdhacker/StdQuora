import { describe, expect, it } from "vitest";
import {
  computeKeyFingerprint,
  exportEncryptedKeys,
  importEncryptedKeys,
  parseKeyImportFile,
} from "./key-portability.ts";

describe("key-portability (import preview, deduplication, encrypted export)", () => {
  it("parses .env, .json, and .txt files and flags existing duplicates", async () => {
    const existingFp = await computeKeyFingerprint("gsk_duplicate_key_123456");
    const envContent = [
      "# comment",
      'GROQ_API_KEY="gsk_duplicate_key_123456"',
      "OPENROUTER_API_KEY=sk-or-v1-unique987654321",
      "export MISTRAL_API_KEY=mistral_test_key_5555",
    ].join("\n");

    const preview = await parseKeyImportFile(envContent, "keys.env", new Set([existingFp]));
    expect(preview.items).toHaveLength(3);
    expect(preview.skippedDuplicates).toBe(1);
    expect(preview.items[0]?.providerId).toBe("groq");
    expect(preview.items[0]?.isDuplicate).toBe(true);
    expect(preview.items[1]?.providerId).toBe("openrouter");
    expect(preview.items[1]?.isDuplicate).toBe(false);
    expect(preview.items[2]?.providerId).toBe("mistral");

    const jsonPreview = await parseKeyImportFile(
      JSON.stringify([
        { providerId: "google-gemini", label: "Work Gemini", apiKey: "AIzaSyntheticKey0001" },
        { providerId: "google-gemini", label: "Duplicate Work", apiKey: "AIzaSyntheticKey0001" },
      ]),
      "keys.json",
      new Set(),
    );
    expect(jsonPreview.items).toHaveLength(2);
    expect(jsonPreview.skippedDuplicates).toBe(1);
    expect(jsonPreview.items[0]?.isDuplicate).toBe(false);
    expect(jsonPreview.items[1]?.isDuplicate).toBe(true);
  });

  it("encrypts exported keys with password and fails decryption with wrong password", async () => {
    const entries = [
      {
        providerId: "groq",
        label: "Primary Groq",
        projectLabel: "Default Org",
        rawKey: "gsk_synthetic_secret_value_for_test",
        isDefault: true,
      },
    ];

    const encrypted = await exportEncryptedKeys(entries, "StrongPass#2026");
    expect(encrypted).not.toContain("gsk_synthetic_secret_value_for_test");
    expect(encrypted).toContain("std-quora-encrypted-keys");

    // Verify plain-text file importer refuses encrypted backup envelopes cleanly (never creates ivBase64 entries)
    const rejectedPreview = await parseKeyImportFile(encrypted, "backup.stdq.json", new Set());
    expect(rejectedPreview.encryptedBackupDetected).toBe(true);
    expect(rejectedPreview.items).toHaveLength(0);

    const restored = await importEncryptedKeys(encrypted, "StrongPass#2026");
    expect(restored).toEqual(entries);

    await expect(importEncryptedKeys(encrypted, "WrongPassword!")).rejects.toThrow(
      /Incorrect password/i,
    );
  });
});
