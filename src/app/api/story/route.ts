import { NextResponse } from "next/server";
import { bad, parseEntries, parseMode, protectedRoute } from "@/lib/api";
import { generateJson } from "@/lib/gemini";
import { normalizeAnalysis, normalizeStory } from "@/lib/normalize";
import { publicEntries, redactAnalysis } from "@/lib/privacy";
import { storyPrompt } from "@/lib/prompts";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  if (!entries) return bad("No records found. Add data first.");
  const analysis = normalizeAnalysis(body.analysis, new Set(entries.map((e) => e.id)));
  // Privacy by construction: private records and insights built on them never reach the model.
  const shareable = publicEntries(entries);
  if (shareable.length === 0) return bad("Everything is marked private, so there is nothing to share.");
  const safeAnalysis = redactAnalysis(analysis, entries);
  const tone = typeof body.tone === "string" ? body.tone.slice(0, 60) : "";
  const { system, user } = storyPrompt(shareable, safeAnalysis, tone, parseMode(body.mode));
  const raw = await generateJson(system, user, 0.7);
  return NextResponse.json({ story: normalizeStory(raw), excluded: entries.length - shareable.length });
});
