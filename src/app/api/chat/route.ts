import { NextResponse } from "next/server";
import { bad, parseEntries, parseLang, parseMode, protectedRoute } from "@/lib/api";
import { normalizeAnalysis } from "@/lib/normalize";
import { askYear } from "@/lib/service";
import type { ChatMessage } from "@/lib/types";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 1000) : "";
  if (!entries) return bad("No records found. Add data first.");
  if (!question) return bad("Type a question first.");
  const analysis = normalizeAnalysis(body.analysis, new Set(entries.map((e) => e.id)));
  const history: ChatMessage[] = (Array.isArray(body.history) ? body.history : [])
    .filter((m): m is ChatMessage => typeof m?.text === "string" && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
  const reply = await askYear(entries, analysis, history, question, parseMode(body.mode), parseLang(body.lang));
  return NextResponse.json({ reply });
});
