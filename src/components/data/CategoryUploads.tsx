"use client";

import { useState } from "react";
import { CATEGORIES, CATEGORY_META, type Category } from "@/lib/categories";
import type { SourceDoc } from "@/lib/types";
import { ACCEPT } from "@/lib/upload";
import GithubImport from "./GithubImport";
import { readUploads } from "./readUploads";
import Spinner from "./Spinner";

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

/** "Bring your year, by category": one labelled upload slot per life category. */
export default function CategoryUploads({ onAdd, onError, disabled }: CategoryUploadsProps) {
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState<Category | null>(null);
  const working = busy !== null;

  async function onFiles(category: Category, input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // lets the same file be chosen again
    if (!files.length) return;
    setBusy(category);
    setProgress(`Reading ${files.length} file${files.length > 1 ? "s" : ""}…`);
    try {
      const { docs, notes, errors, read } = await readUploads(files, category, setProgress);
      if (docs.length) onAdd(docs);
      if (errors.length) onError(errors.join(" "));
      setProgress(
        [`Added ${read} of ${files.length} file${files.length > 1 ? "s" : ""} to ${CATEGORY_META[category].label}.`, ...notes].join(" "),
      );
    } catch (err) {
      setProgress("");
      onError(err instanceof Error ? err.message : "Could not read those files.");
    } finally {
      setBusy(null);
    }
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
            <li key={c} aria-busy={busy === c} className="relative rounded-xl border border-white/10 bg-black/25 p-3">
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
              {busy === c && (
                <div className="mt-2 flex items-center gap-2 text-xs text-white/80">
                  <Spinner />
                  <span>{progress || "Reading…"}</span>
                </div>
              )}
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
