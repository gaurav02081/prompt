import { NextResponse } from "next/server";
import { bad, parseEntries, parseMode, protectedRoute } from "@/lib/api";
import { generateJson } from "@/lib/gemini";
import { normalizeAnalysis } from "@/lib/normalize";
import { analyzePrompt } from "@/lib/prompts";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  if (!entries) return bad("Add at least one record (max 400) before analysing.");
  // Private records are still analysed for the user's own eyes; they are only stripped from the shareable story.
  const { system, user } = analyzePrompt(entries, parseMode(body.mode));
  const raw = await generateJson(system, user, 0.3);
  return NextResponse.json({ analysis: normalizeAnalysis(raw, new Set(entries.map((e) => e.id))) });
});
