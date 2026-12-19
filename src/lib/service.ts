import "server-only";
import { extractPrompt, normalizeExtraction, type ExtractMimeType } from "./extract";
import { generateJson } from "./gemini";
import { normalizeAnalysis, normalizeChat, normalizePlan, normalizeStory } from "./normalize";
import { analyzePrompt, chatPrompt, planPrompt, storyPrompt } from "./prompts";
import { publicEntries, redactAnalysis, redactEntries, redactText } from "./privacy";
import type { Analysis, Category, ChatMessage, ChatReply, Entry, ExtractedDoc, Language, Mode, Plan, Story } from "./types";

/** Shared GenAI operations used by both the web API routes and the MCP server. */

const ids = (entries: Entry[]) => new Set(entries.map((e) => e.id));

/** `profile` (optional everywhere) is the user's me.md self-description: context for tone and goals, never evidence. */
export async function analyzeYear(entries: Entry[], mode: Mode, lang: Language, profile = ""): Promise<Analysis> {
  const { system, user } = analyzePrompt(entries, mode, lang, profile);
  return normalizeAnalysis(await generateJson(system, user, 0.3), ids(entries));
}

export async function askYear(
  entries: Entry[],
  analysis: Analysis,
  history: ChatMessage[],
  question: string,
  mode: Mode,
  lang: Language,
  profile = "",
): Promise<ChatReply> {
  const { system, user } = chatPrompt(entries, analysis, history, question, mode, lang, profile);
  return normalizeChat(await generateJson(system, user, 0.4), ids(entries));
}

export async function planYear(
  entries: Entry[],
  analysis: Analysis,
  goals: string,
  mode: Mode,
  lang: Language,
  profile = "",
): Promise<Plan> {
  const { system, user } = planPrompt(entries, analysis, goals, mode, lang, profile);
  return normalizePlan(await generateJson(system, user, 0.5), ids(entries));
}

export class NothingToShareError extends Error {}

/**
 * Writes the public story. Privacy is enforced in code: private records, insights that rely on them
 * and private words are removed before the model is called, and redacted again on the way out.
 */
export async function writeStory(
  entries: Entry[],
  analysis: Analysis,
  tone: string,
  privateWords: string[],
  mode: Mode,
  lang: Language,
  profile = "",
): Promise<{ story: Story; excluded: number }> {
  const shareable = redactEntries(publicEntries(entries), privateWords);
  if (shareable.length === 0) throw new NothingToShareError("Everything is marked private, so there is nothing to share.");
  const safeAnalysis = JSON.parse(redactText(JSON.stringify(redactAnalysis(analysis, entries)), privateWords)) as Analysis;
  // Only the first name is taken from the profile, and not even that if it is a private word.
  const { system, user } = storyPrompt(shareable, safeAnalysis, tone, mode, lang, redactText(profile, privateWords));
  const story = normalizeStory(await generateJson(system, user, 0.7));
  const scrub = (t: string) => redactText(t, privateWords);
  return {
    story: { title: scrub(story.title), paragraphs: story.paragraphs.map(scrub), highlights: story.highlights.map(scrub) },
    excluded: entries.length - shareable.length,
  };
}

/**
 * Reads a screenshot or PDF (e.g. a PhonePe statement or a screen-time page) into validated rows.
 * The client stores them as an ExtractedDoc, which the parser turns into evidence without heuristics.
 */
export async function extractFile(
  files: { fileName: string; mimeType: ExtractMimeType; data: string }[],
  category: Category,
): Promise<{ rows: ExtractedDoc["rows"]; note: string }> {
  const names = files.map((f) => f.fileName);
  const { system, user } = extractPrompt(category, names);
  const raw = await generateJson(
    system,
    user,
    0.1,
    files.map(({ mimeType, data }) => ({ mimeType, data })),
  );
  const { drafts, note } = normalizeExtraction(raw, names[0], category, names);
  return { rows: drafts.map(({ date, text, category: c }) => ({ date, text, category: c })), note };
}
