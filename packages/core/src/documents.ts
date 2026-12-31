export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_DOCUMENT_PAGES = 150;
export const ALLOWED_DOCUMENT_EXTENSIONS = [
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".json",
  ".pdf",
  ".docx",
] as const;

export interface DocumentValidationResult {
  valid: boolean;
  reason?: string;
}

export interface DocumentChunk {
  index: number;
  label: string;
  text: string;
}

export function validateDocumentFile(name: string, sizeBytes: number): DocumentValidationResult {
  if (sizeBytes <= 0) {
    return { valid: false, reason: "Document is empty (0 bytes)." };
  }
  if (sizeBytes > MAX_DOCUMENT_BYTES) {
    return {
      valid: false,
      reason: `File "${name}" exceeds the 20 MB safety limit.`,
    };
  }
  const lower = name.toLowerCase();
  const hasAllowedExt = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return {
      valid: false,
      reason: `Unsupported file type for "${name}". Allowed: ${ALLOWED_DOCUMENT_EXTENSIONS.join(", ")}.`,
    };
  }
  return { valid: true };
}

/**
 * Extracts readable text from plain-text formats or basic PDF literal text streams locally.
 */
export function extractTextLocallyFromBytes(
  name: string,
  bytes: Uint8Array,
): {
  text: string;
  pageCount: number;
  warning?: string;
} {
  const lower = name.toLowerCase();
  const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  if (lower.endsWith(".pdf")) {
    // Extract literal PDF text operators `( ... ) Tj` / `TJ` where uncompressed, or flag scanned/compressed PDFs cleanly.
    const pageMatches = decoded.match(/\/Type\s*\/Page\b/g);
    const pageCount = Math.min(MAX_DOCUMENT_PAGES, Math.max(1, pageMatches?.length ?? 1));
    const segments: string[] = [];
    const textParenRe = /\(([^()\\]{3,})\)\s*Tj/g;
    let match: RegExpExecArray | null;
    while ((match = textParenRe.exec(decoded)) !== null) {
      if (match[1]) segments.push(match[1]);
    }
    const extracted = segments.join(" ").replace(/\s+/g, " ").trim();
    if (extracted.length > 0) {
      return { text: extracted, pageCount };
    }
    return {
      text: `[PDF local extraction notice] "${name}" uses compressed/binary streams or scanned pages. Paste relevant text excerpts or use a plain-text/Markdown export if text appears incomplete.`,
      pageCount,
      warning: "Compressed or image-based PDF detected; full local OCR is not bundled.",
    };
  }

  if (lower.endsWith(".docx")) {
    const xmlTextMatches = decoded.match(/<w:t[^>]*>([^<]+)<\/w:t>/g) ?? [];
    if (xmlTextMatches.length > 0) {
      const joined = xmlTextMatches
        .map((tag) => tag.replace(/<[^>]+>/g, ""))
        .join(" ")
        .trim();
      return { text: joined, pageCount: Math.max(1, Math.ceil(joined.length / 2500)) };
    }
    return {
      text: `[DOCX local extraction notice] "${name}" is ZIP-compressed; extract or paste text if binary XML is compressed.`,
      pageCount: Math.max(1, Math.ceil(bytes.byteLength / 35000)),
      warning: "Compressed DOCX detected.",
    };
  }

  const lines = decoded.split(/\r?\n/);
  const pageCount = Math.max(1, Math.ceil(lines.length / 60));
  return {
    text: decoded.trim(),
    pageCount,
  };
}

export function chunkDocumentText(
  text: string,
  maxCharsPerChunk = 4000,
  overlapChars = 250,
  onProgress?: (completed: number, total: number) => void,
): DocumentChunk[] {
  const cleaned = text.trim();
  if (!cleaned) return [];

  if (cleaned.length <= maxCharsPerChunk) {
    onProgress?.(1, 1);
    return [{ index: 1, label: "Chunk 1", text: cleaned }];
  }

  const step = Math.max(200, maxCharsPerChunk - overlapChars);
  const totalEstimated = Math.ceil(cleaned.length / step);
  const chunks: DocumentChunk[] = [];

  for (let start = 0, idx = 1; start < cleaned.length; start += step, idx++) {
    const slice = cleaned.slice(start, start + maxCharsPerChunk);
    chunks.push({ index: idx, label: `Chunk ${idx}`, text: slice });
    onProgress?.(Math.min(idx, totalEstimated), totalEstimated);
    if (start + maxCharsPerChunk >= cleaned.length) break;
  }

  return chunks;
}
