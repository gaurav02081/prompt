import { CATEGORY_META, isCategory, type Category } from "./categories";
import type { ChatDraft } from "./chatImport";

/**
 * Turning screenshots and PDFs (PhonePe statements, screen-time pages, calendar views, photos)
 * into evidence drafts. Gemini reads the file; this module owns the prompt and, because model
 * output is never trusted, validates every row before it can become evidence.
 */

export const MAX_EXTRACTED_ROWS = 150;
export const EXTRACT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"] as const;
export type ExtractMimeType = (typeof EXTRACT_MIME_TYPES)[number];

const FOCUS: Record<Category, string> = {
  finance:
    "Each transaction: date, merchant or person, DEBIT or CREDIT, amount in ₹, and a spending category (food, travel, shopping, bills, rent, subscriptions, transfers, other).",
  screenTime:
    "Each app with its usage time (as '2h 15m'), plus the period (day, week or month) and the date range shown. Say in the note which dates the screenshot covers.",
  calendar: "Each event: date, title and duration if visible. Mark recurring meetings.",
  photos:
    "One row per photo: the date (from EXIF-like overlays or context, else null), the place if recognisable, and a short neutral description of the scene and activity. Never identify people by name.",
  aiChats: "Each conversation: date, title and what the user asked.",
  productivity:
    "Each task, habit or project item: date, what it was and whether it was done. For a GitHub contribution graph: one row per month with its visible activity level (none, low, medium, high) and any total shown.",
  journal: "Each dated note or paragraph, summarised faithfully.",
};

/** One prompt for one or several files (e.g. a batch of photos), read in the order given. */
export function extractPrompt(category: Category, fileNames: string | string[]): { system: string; user: string } {
  const names = typeof fileNames === "string" ? [fileNames] : fileNames;
  return {
    system: [
      "You turn a person's file (a screenshot, photo or PDF) into factual records for their year-in-review.",
      "Only record what is visibly in the file. Never guess amounts, dates or names that are not shown; use null for an unknown date.",
      "Dates must be YYYY-MM-DD or YYYY-MM. A date in the file name (like 2026-03-goa.jpg) counts as shown.",
      "Keep each text under 200 characters and in the file's own words where possible.",
      `Return JSON: {"rows":[{"file":string,"date":string|null,"text":string,"category":"${Object.keys(CATEGORY_META).join('"|"')}"}],"note":string}, where "file" is the file name the row came from.`,
      `At most ${MAX_EXTRACTED_ROWS} rows. Use "note" to say what you could not read.`,
    ].join("\n"),
    user: `${names.length > 1 ? "Files, in order" : "File"}: ${names.join(", ")}\nExpected kind: ${CATEGORY_META[category].label}. ${FOCUS[category]}`,
  };
}

const DATE = /^20\d{2}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;

/** A date in a file name such as "2026-03-goa.jpg" or "2026_07_14 beach.png" (YYYY-MM or YYYY-MM-DD). */
export function dateFromFileName(name: string): string | null {
  const m = name.match(/(20\d{2})[-_.](0[1-9]|1[0-2])(?:[-_.](0[1-9]|[12]\d|3[01]))?/);
  return m ? (m[3] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[1]}-${m[2]}`) : null;
}

/** Keeps only well-formed rows: bounded text, valid dates (else null) and a known category (else `fallback`). */
export function normalizeExtraction(
  raw: unknown,
  source: string,
  fallback: Category,
  fileNames: string[] = [source],
): { drafts: ChatDraft[]; note: string } {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const rows = Array.isArray(obj.rows) ? obj.rows : [];
  const drafts = rows
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => {
      const text = typeof r.text === "string" ? r.text.replace(/\s+/g, " ").trim().slice(0, 300) : "";
      // Only trust a file name we actually sent; in a batch, a row without one gets no name-based date.
      const file = typeof r.file === "string" && fileNames.includes(r.file) ? r.file : fileNames.length === 1 ? fileNames[0] : "";
      // The model's date wins; else a date in the row's file name (photos are often named by day).
      const date = typeof r.date === "string" && DATE.test(r.date) ? r.date : dateFromFileName(file);
      // An invalid model category falls back to the upload slot the user picked, which beats guessing from the file name.
      const category = isCategory(r.category) ? r.category : fallback;
      return { source, date, text, category };
    })
    .filter((d) => d.text.length > 1)
    .slice(0, MAX_EXTRACTED_ROWS);
  return { drafts, note: typeof obj.note === "string" ? obj.note.slice(0, 300) : "" };
}
