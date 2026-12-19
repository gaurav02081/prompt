import { NextResponse } from "next/server";
import { bad, parseEntries, parseMode, protectedRoute } from "@/lib/api";
import { generateJson } from "@/lib/gemini";
import { normalizeAnalysis, normalizePlan } from "@/lib/normalize";
import { planPrompt } from "@/lib/prompts";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  if (!entries) return bad("No records found. Add data first.");
  const known = new Set(entries.map((e) => e.id));
  const analysis = normalizeAnalysis(body.analysis, known);
  const goals = typeof body.goals === "string" ? body.goals.slice(0, 1000) : "";
  const { system, user } = planPrompt(entries, analysis, goals, parseMode(body.mode));
  const raw = await generateJson(system, user, 0.5);
  return NextResponse.json({ plan: normalizePlan(raw, known) });
});
