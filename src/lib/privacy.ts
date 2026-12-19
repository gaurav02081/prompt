import type { Analysis, Category, Entry, Insight } from "./types";

/**
 * Categories that are private by default: AI chats and photos are analysed for the owner but
 * left out of the story and Wrapped until the user explicitly makes a record public.
 */
export const DEFAULT_PRIVATE_CATEGORIES: readonly Category[] = ["aiChats", "photos"];

export const isPrivateByDefault = (category: Category | undefined): boolean =>
  category !== undefined && DEFAULT_PRIVATE_CATEGORIES.includes(category);

export function publicEntries(entries: Entry[]): Entry[] {
  return entries.filter((e) => !e.private);
}

/** An insight is shareable only if the user did not hide it and none of its evidence is private. */
export function isInsightShareable(insight: Insight, privateIds: Set<string>): boolean {
  return !insight.private && !insight.evidence.some((id) => privateIds.has(id));
}

/** Removes every private entry and every insight/month that leans on private evidence. */
export function redactAnalysis(analysis: Analysis, entries: Entry[]): Analysis {
  const privateIds = new Set(entries.filter((e) => e.private).map((e) => e.id));
  const keep = (list: Insight[]) => list.filter((i) => isInsightShareable(i, privateIds));
  return {
    ...analysis,
    months: analysis.months
      .map((m) => ({ ...m, evidence: m.evidence.filter((id) => !privateIds.has(id)) }))
      .filter((m) => m.evidence.length > 0),
    patterns: keep(analysis.patterns),
    turningPoints: keep(analysis.turningPoints),
    blindSpots: keep(analysis.blindSpots),
    ...(analysis.categoryNotes
      ? {
          categoryNotes: analysis.categoryNotes.filter((n) => n.evidence.length > 0 && !n.evidence.some((id) => privateIds.has(id))),
        }
      : {}),
  };
}

const MASK = "[private]";

/** Cleans a user-supplied list of private words/phrases (trimmed, de-duplicated, max 50). */
export function cleanPrivateWords(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [
    ...new Set(
      v
        .filter((w): w is string => typeof w === "string")
        .map((w) => w.trim())
        .filter((w) => w.length >= 2),
    ),
  ].slice(0, 50);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Masks every private word/phrase (case-insensitive, whole-word) in a piece of text. */
export function redactText(text: string, words: string[]): string {
  if (words.length === 0) return text;
  const pattern = new RegExp(`\\b(${words.map(escapeRegExp).join("|")})\\b`, "gi");
  return text.replace(pattern, MASK);
}

export function redactEntries(entries: Entry[], words: string[]): Entry[] {
  return entries.map((e) => ({ ...e, text: redactText(e.text, words) }));
}
