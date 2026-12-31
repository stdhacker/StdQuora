import { describe, expect, it, vi } from "vitest";
import {
  chunkDocumentText,
  extractTextLocallyFromBytes,
  MAX_DOCUMENT_BYTES,
  validateDocumentFile,
} from "./documents.ts";

describe("document validation, local extraction, and chunking", () => {
  it("rejects oversized and unsupported file types", () => {
    expect(validateDocumentFile("notes.md", 1024).valid).toBe(true);
    expect(validateDocumentFile("malware.exe", 500).valid).toBe(false);
    expect(validateDocumentFile("huge.pdf", MAX_DOCUMENT_BYTES + 1).valid).toBe(false);
    expect(validateDocumentFile("empty.txt", 0).valid).toBe(false);
  });

  it("extracts plain text locally and chunks with progress callbacks", () => {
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
