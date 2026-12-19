import { NextResponse } from "next/server";
import { bad, parseEntries, parseMode, protectedRoute } from "@/lib/api";
import { generateJson } from "@/lib/gemini";
import { normalizeAnalysis, normalizeChat } from "@/lib/normalize";
import { chatPrompt } from "@/lib/prompts";
import type { ChatMessage } from "@/lib/types";

export const maxDuration = 120;

export const POST = protectedRoute(async (body) => {
  const entries = parseEntries(body.entries);
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 1000) : "";
  if (!entries) return bad("No records found. Add data first.");
  if (!question) return bad("Type a question first.");
  const known = new Set(entries.map((e) => e.id));
  const analysis = normalizeAnalysis(body.analysis, known);
  const history: ChatMessage[] = (Array.isArray(body.history) ? body.history : [])
    .filter((m): m is ChatMessage => typeof m?.text === "string" && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
  const { system, user } = chatPrompt(entries, analysis, history, question, parseMode(body.mode));
  const raw = await generateJson(system, user, 0.4);
  return NextResponse.json({ reply: normalizeChat(raw, known) });
});
