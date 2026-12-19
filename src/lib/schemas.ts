import { z } from "zod";
import { CATEGORIES, isCategory } from "./categories";
import { EXTRACT_MIME_TYPES } from "./extract";
import { normalizeAnalysis } from "./normalize";
import { cleanPrivateWords } from "./privacy";
import { MAX_ENTRIES, MAX_ENTRY_CHARS } from "./parse";
import type { Entry } from "./types";

/**
 * Request-body schemas for the AI routes. Every field is validated and size-capped at the edge,
 * so the service layer only ever sees well-formed, bounded input.
 */

const clipped = (max: number) => z.string().transform((s) => s.trim().slice(0, max));

export const entrySchema = z.object({
  id: z.string().regex(/^E\d{1,4}$/, "Invalid record ID"),
  text: z.string().transform((s) => s.slice(0, MAX_ENTRY_CHARS)),
  source: clipped(80).catch("pasted"),
  date: z
    .string()
    .transform((s) => s.slice(0, 10))
    .nullable()
    .catch(null),
  private: z.boolean().catch(false),
  category: z
    .unknown()
    .transform((v) => (isCategory(v) ? v : undefined))
    .optional(),
  amount: z.number().nullable().optional().catch(null),
  minutes: z.number().min(0).max(100_000).nullable().optional().catch(null),
  label: z.string().max(80).nullable().optional().catch(null),
}) satisfies z.ZodType<Entry, unknown>;

export const modeSchema = z.enum(["personal", "team"]).catch("personal");
export const languageSchema = z.enum(["en", "hi", "hinglish"]).catch("en");

const entriesSchema = z.array(entrySchema).min(1).max(MAX_ENTRIES);

/** Optional "About me" self-description (me.md). Context for tone and goals only, never evidence. */
export const MAX_PROFILE_CHARS = 2000;

const baseSchema = z.object({
  entries: entriesSchema,
  mode: modeSchema,
  lang: languageSchema,
  profile: clipped(MAX_PROFILE_CHARS).catch(""),
});

const analysisFields = baseSchema.extend({ analysis: z.unknown() });

/** The analysis comes back from the browser, so it is re-normalized against the submitted records. */
function withTrustedAnalysis<T extends { entries: Entry[]; analysis: unknown }>({ analysis, ...rest }: T) {
  return { ...rest, analysis: normalizeAnalysis(analysis, new Set(rest.entries.map((e) => e.id))) };
}

export const analyzeRequest = baseSchema;

export const chatRequest = analysisFields
  .extend({
    question: clipped(1000).pipe(z.string().min(1, "Type a question first.")),
    history: z
      .array(z.object({ role: z.enum(["user", "assistant"]), text: clipped(1500) }))
      .max(40)
      .catch([]),
  })
  .transform(withTrustedAnalysis);

export const planRequest = analysisFields.extend({ goals: clipped(1000).catch("") }).transform(withTrustedAnalysis);

export const storyRequest = analysisFields
  .extend({ tone: clipped(60).catch(""), privateWords: z.unknown().optional().transform(cleanPrivateWords) })
  .transform(withTrustedAnalysis);

/** ~3 MB of file once base64-encoded: fits under the hosting platform's request body limit. */
export const MAX_EXTRACT_CHARS = 4_000_000;

/** Images per request: a batch of photos is read in one Gemini call instead of one call each. */
export const MAX_EXTRACT_FILES = 6;

const extractFile = z.object({
  fileName: z.string().trim().min(1, "The file needs a name.").max(120, "That file name is too long."),
  mimeType: z.enum(EXTRACT_MIME_TYPES, "Only JPEG, PNG, WebP, HEIC images or PDF files can be read."),
  data: z
    .string()
    .min(1, "The file is empty.")
    .max(MAX_EXTRACT_CHARS, "That file is too large (max about 3 MB).")
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "The file data must be base64."),
});

export const extractRequest = extractFile
  .extend({
    category: z.enum(CATEGORIES).catch("journal"),
    /** Further images read in the same call (PDFs go one per request). */
    more: z
      .array(extractFile.extend({ mimeType: z.enum(EXTRACT_MIME_TYPES.filter((t) => t !== "application/pdf") as ["image/jpeg"]) }))
      .max(MAX_EXTRACT_FILES - 1, `At most ${MAX_EXTRACT_FILES} images at once.`)
      .default([]),
  })
  .refine((r) => r.data.length + r.more.reduce((n, f) => n + f.data.length, 0) <= MAX_EXTRACT_CHARS, {
    message: "Those files are too large together (max about 3 MB).",
  })
  .transform(({ fileName, mimeType, data, more, category }) => ({ category, files: [{ fileName, mimeType, data }, ...more] }));

export const loginRequest = z.object({
  email: z.string().max(200).catch(""),
  password: z.string().max(200).catch(""),
});

/** Turns a Zod error into one short, user-facing sentence. */
export function describeIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Invalid request.";
  if (issue.path[0] === "entries") return `Add at least one record (max ${MAX_ENTRIES}) first.`;
  return issue.message;
}
