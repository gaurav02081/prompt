import { NextResponse } from "next/server";
import { bad, parseEntries, parseLang, parseMode, protectedRoute } from "@/lib/api";
import { normalizeAnalysis } from "@/lib/normalize";
import { cleanPrivateWords } from "@/lib/privacy";
import { writeStory } from "@/lib/service";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  if (!entries) return bad("No records found. Add data first.");
  const analysis = normalizeAnalysis(body.analysis, new Set(entries.map((e) => e.id)));
  const tone = typeof body.tone === "string" ? body.tone.slice(0, 60) : "";
  const result = await writeStory(entries, analysis, tone, cleanPrivateWords(body.privateWords), parseMode(body.mode), parseLang(body.lang));
  return NextResponse.json(result);
});
