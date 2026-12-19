import type { Category } from "@/lib/categories";
import { postJson } from "@/lib/client";
import type { ExtractedDoc, SourceDoc } from "@/lib/types";
import { PHOTO_MAX_SIDE, extractedDoc, fileKind, jsonToDoc, planBatches, sizeError } from "@/lib/upload";
import { downscaleImage, pdfToBase64 } from "./readFile";

/**
 * Turns the files dropped on one category slot into SourceDocs. Text, CSV, calendar and chat exports
 * are read in the browser. PDFs go to Gemini one by one; images go in batches (one Gemini call per
 * few images), so 30 photos cost a handful of requests instead of 30.
 */

interface ExtractResponse {
  rows: ExtractedDoc["rows"];
  note: string;
}

export interface UploadResult {
  docs: SourceDoc[];
  notes: string[];
  errors: string[];
  /** Files that became evidence. */
  read: number;
}

type Encoded = { fileName: string; mimeType: string; data: string };

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

async function extract(files: Encoded[], category: Category): Promise<ExtractResponse> {
  const [first, ...more] = files;
  return postJson<ExtractResponse>("/api/extract", { ...first, category, more });
}

/** A text file, chat export or PDF: one file in, one doc out. */
async function readSingle(file: File, kind: "text" | "json" | "pdf", category: Category, progress: (msg: string) => void) {
  if (kind === "text") return { doc: { name: file.name, content: await file.text(), category } };
  if (kind === "json") {
    progress(`Reading ${file.name}…`);
    const doc = jsonToDoc(file.name, await file.text(), category);
    if (!doc) throw new Error(`${file.name} is not a ChatGPT or Claude export and is too large to keep.`);
    return { doc };
  }
  const pdf = await pdfToBase64(file); // throws a clear message for password-protected statements
  progress(`Reading ${file.name} with Gemini…`);
  const res = await extract([{ fileName: file.name, ...pdf }], category);
  if (!res.rows.length) throw new Error(`No records found in ${file.name}.${res.note ? ` ${res.note}` : ""}`);
  return { doc: extractedDoc(file.name, res.rows, category), note: res.note };
}

export async function readUploads(files: File[], category: Category, progress: (msg: string) => void): Promise<UploadResult> {
  const out: UploadResult = { docs: [], notes: [], errors: [], read: 0 };
  const images: File[] = [];

  for (const file of files) {
    const kind = fileKind(file.name, file.type);
    const tooBig = sizeError(file.name, kind, file.size);
    if (tooBig) out.errors.push(tooBig);
    else if (kind === "image") images.push(file);
    else if (kind === "unsupported")
      out.errors.push(
        /\.zip$/i.test(file.name)
          ? `${file.name} is a zip: double-click it to unzip, then upload the .ics (calendar) or .json (chats) files inside.`
          : `${file.name} is not a supported file type.`,
      );
    else {
      try {
        const { doc, note } = await readSingle(file, kind, category, progress);
        out.docs.push(doc);
        out.read += 1;
        if (note) out.notes.push(`${file.name}: ${note}`);
      } catch (e) {
        out.errors.push(errorText(e, `Could not read ${file.name}.`));
      }
    }
  }

  if (!images.length) return out;
  progress(`Preparing ${images.length} image${images.length > 1 ? "s" : ""}…`);
  const maxSide = category === "photos" ? PHOTO_MAX_SIDE : undefined; // screenshots keep detail for small text
  const encoded: Encoded[] = await Promise.all(images.map(async (f) => ({ fileName: f.name, ...(await downscaleImage(f, maxSide)) })));
  const batches = planBatches(encoded);
  for (const [i, batch] of batches.entries()) {
    const label = batch.length > 1 ? `${batch[0].fileName} +${batch.length - 1} more` : batch[0].fileName;
    progress(`Reading ${label} with Gemini (${i + 1} of ${batches.length})…`);
    try {
      const res = await extract(batch, category);
      if (!res.rows.length) throw new Error(`No records found in ${label}.${res.note ? ` ${res.note}` : ""}`);
      out.docs.push(extractedDoc(label, res.rows, category));
      out.read += batch.length;
      if (res.note) out.notes.push(`${label}: ${res.note}`);
    } catch (e) {
      out.errors.push(errorText(e, `Could not read ${label}.`));
    }
  }
  return out;
}
