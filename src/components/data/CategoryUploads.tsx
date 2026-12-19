"use client";

import { useState } from "react";
import { CATEGORIES, CATEGORY_META, type Category } from "@/lib/categories";
import { postJson } from "@/lib/client";
import type { ExtractedDoc, SourceDoc } from "@/lib/types";
import { ACCEPT, extractedDoc, fileKind, jsonToDoc, sizeError } from "@/lib/upload";
import GithubImport from "./GithubImport";
import { downscaleImage, fileToBase64 } from "./readFile";

interface ExtractResponse {
  rows: ExtractedDoc["rows"];
  note: string;
}

interface CategoryUploadsProps {
  /** Called once per batch with the new docs (already tagged with their slot's category). */
  onAdd: (docs: SourceDoc[]) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

/** Short "how to export" steps shown under each slot. */
const HOW_TO: Record<Category, string> = {
  finance: "PhonePe app → History → ⋮ / Download statement → choose period → PDF. Upload the PDF or screenshots.",
  screenTime: "Android: Settings → Digital Wellbeing. iPhone: Settings → Screen Time. Screenshot the app list.",
  calendar: "Google Calendar → Settings → Import & export → Export, then upload the .ics file.",
  photos: "takeout.google.com → select Google Photos → upload the JSON files or a few photos.",
  aiChats: "ChatGPT: Settings → Data controls → Export data → conversations.json. Claude: Settings → Privacy → Export data.",
  productivity: "Export tasks or a habit-tracker CSV, or paste notes.",
  journal: "Paste or upload diary notes, journals or retrospectives (.txt / .md).",
};

/** Reads one file into a SourceDoc: text locally, chat exports compacted locally, images and PDFs via Gemini. */
async function readOne(file: File, category: Category, progress: (msg: string) => void): Promise<{ doc: SourceDoc; note?: string }> {
  const kind = fileKind(file.name, file.type);
  const tooBig = sizeError(file.name, kind, file.size);
  if (tooBig) throw new Error(tooBig);

  if (kind === "text") return { doc: { name: file.name, content: await file.text(), category } };
  if (kind === "json") {
    progress(`Reading ${file.name}…`);
    const doc = jsonToDoc(file.name, await file.text(), category);
    if (!doc) throw new Error(`${file.name} is not a ChatGPT or Claude export and is too large to keep.`);
    return { doc };
  }

  progress(`Reading ${file.name} with Gemini…`);
  const { data, mimeType } = kind === "image" ? await downscaleImage(file) : await fileToBase64(file);
  const res = await postJson<ExtractResponse>("/api/extract", { fileName: file.name, mimeType, data, category });
  if (!res.rows.length) throw new Error(`No records found in ${file.name}.${res.note ? ` ${res.note}` : ""}`);
  return { doc: extractedDoc(file.name, res.rows, category), note: res.note };
}

/** "Bring your year, by category": one labelled upload slot per life category. */
export default function CategoryUploads({ onAdd, onError, disabled }: CategoryUploadsProps) {
  const [progress, setProgress] = useState("");
  const [working, setWorking] = useState(false);

  async function onFiles(category: Category, input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // lets the same file be chosen again
    if (!files.length) return;
    setWorking(true);
    const added: SourceDoc[] = [];
    const notes: string[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const { doc, note } = await readOne(file, category, setProgress);
        added.push(doc);
        if (note) notes.push(`${file.name}: ${note}`);
      } catch (e) {
        errors.push(e instanceof Error ? e.message : `Could not read ${file.name}.`);
      }
    }
    if (added.length) onAdd(added);
    if (errors.length) onError(errors.join(" "));
    setProgress(
      [`Added ${added.length} of ${files.length} file${files.length > 1 ? "s" : ""} to ${CATEGORY_META[category].label}.`, ...notes].join(
        " ",
      ),
    );
    setWorking(false);
  }

  return (
    <section aria-labelledby="h-slots">
      <h2 id="h-slots" className="font-semibold">
        Bring your year, by category
      </h2>
      <p className="mt-1 text-sm text-white/60">
        Text, CSV, calendar and chat exports are read in your browser. Screenshots and PDFs are read by Gemini. AI chats and photos start
        private.
      </p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((c) => {
          const meta = CATEGORY_META[c];
          const id = `upload-${c}`;
          return (
            <li key={c} className="rounded-xl border border-white/10 bg-black/25 p-3">
              <label htmlFor={id} className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true">{meta.icon}</span> {meta.label}
              </label>
              <p id={`${id}-hint`} className="mt-0.5 text-xs text-white/55">
                {meta.hint}
              </p>
              <input
                id={id}
                type="file"
                multiple
                accept={ACCEPT}
                aria-describedby={`${id}-hint`}
                disabled={disabled || working}
                onChange={(e) => onFiles(c, e.currentTarget)}
                className="mt-2 block w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-white/15 file:px-2.5 file:py-1 file:text-white disabled:opacity-50"
              />
              {c === "productivity" && <GithubImport disabled={disabled || working} onImported={(doc) => onAdd([doc])} onError={onError} />}
              <details className="mt-2 text-xs text-white/60">
                <summary className="cursor-pointer hover:text-white">
                  How to export <span className="sr-only">{meta.label}</span>
                </summary>
                <p className="mt-1 leading-relaxed">{HOW_TO[c]}</p>
              </details>
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" role="status" className="mt-2 min-h-5 text-sm text-white/70">
        {progress}
      </p>
    </section>
  );
}
