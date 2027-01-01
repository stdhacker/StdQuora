import { describe, expect, it, vi } from "vitest";
import {
  chunkDocumentText,
  extractTextLocallyFromBytes,
  formatBytes,
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
  validateDocumentFile,
  validateImageFile,
} from "./documents.ts";

describe("document & image validation, local extraction, and chunking", () => {
  it("validates documents, code files, images, and rejects invalid/oversized files", () => {
    expect(validateDocumentFile("notes.md", 1024).valid).toBe(true);
    expect(validateDocumentFile("index.ts", 2048).valid).toBe(true);
    expect(validateDocumentFile("schema.sql", 512).valid).toBe(true);
    expect(validateDocumentFile("malware.exe", 500).valid).toBe(false);
    expect(validateDocumentFile("huge.pdf", MAX_DOCUMENT_BYTES + 1).valid).toBe(false);
    expect(validateDocumentFile("empty.txt", 0).valid).toBe(false);

    expect(validateImageFile("photo.png", "image/png", 4096).valid).toBe(true);
    expect(validateImageFile("gif.gif", "image/gif", 1024).valid).toBe(false);
    expect(validateImageFile("huge.jpg", "image/jpeg", MAX_IMAGE_BYTES + 1).valid).toBe(false);
    expect(formatBytes(1536)).toBe("1.5 KB");
  });

  it("flags binary-corrupt text files cleanly and extracts plain text with chunking", () => {
    const corrupt = extractTextLocallyFromBytes(
      "broken.ts",
      new Uint8Array([0x41, 0x00, 0x00, 0x42]),
    );
    expect(corrupt.warning).toBeDefined();

    const bytes = new TextEncoder().encode("Line 1\n".repeat(1200));
    const extracted = extractTextLocallyFromBytes("report.txt", bytes);
    expect(extracted.text.length).toBeGreaterThan(5000);
    expect(extracted.pageCount).toBeGreaterThan(1);

    const progress = vi.fn();
    const chunks = chunkDocumentText(extracted.text, 2500, 200, progress);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0]?.label).toBe("Chunk 1");
    expect(progress).toHaveBeenCalled();
  });
});
