import "server-only";
import { generateJson } from "./gemini";
import { normalizeAnalysis, normalizeChat, normalizePlan, normalizeStory } from "./normalize";
import { analyzePrompt, chatPrompt, planPrompt, storyPrompt } from "./prompts";
import { publicEntries, redactAnalysis, redactEntries, redactText } from "./privacy";
import type { Analysis, ChatMessage, ChatReply, Entry, Language, Mode, Plan, Story } from "./types";

/** Shared GenAI operations used by both the web API routes and the MCP server. */

const ids = (entries: Entry[]) => new Set(entries.map((e) => e.id));

export async function analyzeYear(entries: Entry[], mode: Mode, lang: Language): Promise<Analysis> {
  const { system, user } = analyzePrompt(entries, mode, lang);
  return normalizeAnalysis(await generateJson(system, user, 0.3), ids(entries));
}

export async function askYear(
  entries: Entry[],
  analysis: Analysis,
  history: ChatMessage[],
  question: string,
  mode: Mode,
  lang: Language,
): Promise<ChatReply> {
  const { system, user } = chatPrompt(entries, analysis, history, question, mode, lang);
  return normalizeChat(await generateJson(system, user, 0.4), ids(entries));
}

export async function planYear(entries: Entry[], analysis: Analysis, goals: string, mode: Mode, lang: Language): Promise<Plan> {
  const { system, user } = planPrompt(entries, analysis, goals, mode, lang);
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
): Promise<{ story: Story; excluded: number }> {
  const shareable = redactEntries(publicEntries(entries), privateWords);
  if (shareable.length === 0) throw new NothingToShareError("Everything is marked private, so there is nothing to share.");
  const safeAnalysis = JSON.parse(redactText(JSON.stringify(redactAnalysis(analysis, entries)), privateWords)) as Analysis;
  const { system, user } = storyPrompt(shareable, safeAnalysis, tone, mode, lang);
  const story = normalizeStory(await generateJson(system, user, 0.7));
  const scrub = (t: string) => redactText(t, privateWords);
  return {
    story: { title: scrub(story.title), paragraphs: story.paragraphs.map(scrub), highlights: story.highlights.map(scrub) },
    excluded: entries.length - shareable.length,
  };
}
