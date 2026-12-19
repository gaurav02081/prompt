import type { Category, ExtractedDoc, SourceDoc } from "./types";
import { parseChatExport } from "./chatImport";

/**
 * Pure helpers for the category upload slots: which files we accept, how big they may be and how
 * AI-chat exports are shrunk before saving. No DOM access, so every rule is unit-tested.
 */

export type FileKind = "text" | "json" | "image" | "pdf" | "unsupported";

/** Plain text, notes, CSV and calendar exports. */
export const MAX_TEXT_BYTES = 500_000;
/** Real ChatGPT exports are often 50+ MB; only the compact summary is ever stored. */
export const MAX_JSON_BYTES = 80_000_000;
/** Images are downscaled in the browser first, so this guards only the original file. */
export const MAX_IMAGE_BYTES = 25_000_000;
export const MAX_PDF_BYTES = 3_000_000;
/** Longest side, in pixels, of an image sent to /api/extract. */
export const IMAGE_MAX_SIDE = 1600;
export const IMAGE_QUALITY = 0.8;
/** Photos only need the scene, so they are sent smaller, which lets more fit in one request. */
export const PHOTO_MAX_SIDE = 1024;
/** Images per /api/extract call, and the base64 budget for one call (the server enforces both). */
export const MAX_BATCH_IMAGES = 6;
export const MAX_BATCH_CHARS = 3_600_000;

export const LOCKED_PDF_MESSAGE =
  "is password-protected. Open it (e.g. in Preview), enter the password, then File → Export as PDF and upload that copy.";

/** True when a PDF is encrypted (PhonePe statements usually are): its trailer names an /Encrypt dictionary. */
export function isEncryptedPdf(bytes: Uint8Array): boolean {
  // Latin-1 keeps every byte as one character, so the marker is found even in binary sections.
  return /\/Encrypt\b/.test(new TextDecoder("latin1").decode(bytes));
}

/** Groups encoded images into requests of at most `maxCount` images and `maxChars` of base64, keeping order. */
export function planBatches<T extends { data: string }>(items: T[], maxCount = MAX_BATCH_IMAGES, maxChars = MAX_BATCH_CHARS): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let chars = 0;
  for (const item of items) {
    if (current.length && (current.length >= maxCount || chars + item.data.length > maxChars)) {
      batches.push(current);
      current = [];
      chars = 0;
    }
    current.push(item);
    chars += item.data.length;
  }
  if (current.length) batches.push(current);
  return batches;
}

export const ACCEPT = ".txt,.md,.csv,.ics,.json,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";

const TEXT_EXT = /\.(txt|md|csv|ics)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

/** Classifies a file by extension first, then MIME type (some browsers leave HEIC types blank). */
export function fileKind(name: string, mimeType = ""): FileKind {
  if (/\.json$/i.test(name) || mimeType === "application/json") return "json";
  if (TEXT_EXT.test(name) || mimeType.startsWith("text/")) return "text";
  if (/\.pdf$/i.test(name) || mimeType === "application/pdf") return "pdf";
  if (IMAGE_EXT.test(name) || mimeType.startsWith("image/")) return "image";
  return "unsupported";
}

const LIMITS: Record<Exclude<FileKind, "unsupported">, number> = {
  text: MAX_TEXT_BYTES,
  json: MAX_JSON_BYTES,
  image: MAX_IMAGE_BYTES,
  pdf: MAX_PDF_BYTES,
};

export function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${Math.round(bytes / 1_000_000)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}

/** Returns a user-facing reason the file cannot be used, or null when it is fine. */
export function sizeError(name: string, kind: FileKind, bytes: number): string | null {
  if (kind === "unsupported") return `${name} is not a supported file type and was skipped.`;
  const limit = LIMITS[kind];
  return bytes > limit ? `${name} is larger than ${formatBytes(limit)} and was skipped.` : null;
}

/** Strips a `data:...;base64,` prefix so only the raw base64 payload is sent to the API. */
export function stripDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return dataUrl.startsWith("data:") && comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

/** Base64-encodes bytes in chunks, so large PDFs do not overflow the call stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

/** Target size for an image whose longest side must not exceed `maxSide` (never upscales). */
export function scaledSize(width: number, height: number, maxSide = IMAGE_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function extractedDoc(name: string, rows: ExtractedDoc["rows"], category?: Category): SourceDoc {
  const doc: ExtractedDoc = { kind: "yearwise-extract", rows };
  return { name, content: JSON.stringify(doc), category };
}

/**
 * Turns a dropped .json file into a SourceDoc. Chat exports become a compact ExtractedDoc
 * (never the raw export, which would not fit in localStorage); other JSON is kept as text.
 * Returns null when the file is a large non-chat JSON that cannot be stored.
 */
export function jsonToDoc(name: string, content: string, category?: Category): SourceDoc | null {
  const chats = parseChatExport(content, name);
  if (chats)
    return extractedDoc(
      name,
      chats.map(({ date, text, category: c }) => ({ date, text, category: c })),
      "aiChats",
    );
  return content.length > MAX_TEXT_BYTES ? null : { name, content, category };
}
