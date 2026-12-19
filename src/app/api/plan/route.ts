import { NextResponse } from "next/server";
import { bad, parseEntries, parseLang, parseMode, protectedRoute } from "@/lib/api";
import { normalizeAnalysis } from "@/lib/normalize";
import { planYear } from "@/lib/service";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  if (!entries) return bad("No records found. Add data first.");
  const analysis = normalizeAnalysis(body.analysis, new Set(entries.map((e) => e.id)));
  const goals = typeof body.goals === "string" ? body.goals.slice(0, 1000) : "";
  return NextResponse.json({ plan: await planYear(entries, analysis, goals, parseMode(body.mode), parseLang(body.lang)) });
});
