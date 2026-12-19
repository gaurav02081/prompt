import { NextResponse } from "next/server";
import { bad, parseEntries, parseLang, parseMode, protectedRoute } from "@/lib/api";
import { analyzeYear } from "@/lib/service";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  if (!entries) return bad("Add at least one record (max 400) before analysing.");
  // Private records are analysed for the user's own eyes only; they are stripped from the shareable story.
  return NextResponse.json({ analysis: await analyzeYear(entries, parseMode(body.mode), parseLang(body.lang)) });
});
