import { z } from "zod";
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
}) satisfies z.ZodType<Entry, unknown>;

export const modeSchema = z.enum(["personal", "team"]).catch("personal");
export const languageSchema = z.enum(["en", "hi", "hinglish"]).catch("en");

const entriesSchema = z.array(entrySchema).min(1).max(MAX_ENTRIES);

const baseSchema = z.object({ entries: entriesSchema, mode: modeSchema, lang: languageSchema });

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
  .extend({ tone: clipped(60).catch(""), privateWords: z.unknown().transform(cleanPrivateWords) })
  .transform(withTrustedAnalysis);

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
