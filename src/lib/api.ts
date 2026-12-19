import "server-only";
import { cookies } from "next/headers";
import { NextResponse, connection } from "next/server";
import { SESSION_COOKIE, verifySession } from "./auth";
import { GeminiError } from "./gemini";
import { NothingToShareError } from "./service";
import { MAX_ENTRIES, MAX_ENTRY_CHARS } from "./parse";
import type { Entry, Language, Mode } from "./types";

const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const LIMIT = 20;

/** Simple per-user sliding-window rate limit to protect the AI quota. */
export function rateLimited(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > LIMIT;
}

export async function requireUser(): Promise<string | null> {
  await connection(); // session expiry depends on the current time: always evaluate per request
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Validates entries coming from the browser: shape, size and ID format. */
export function parseEntries(v: unknown): Entry[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_ENTRIES) return null;
  const out: Entry[] = [];
  for (const raw of v) {
    if (typeof raw !== "object" || raw === null) return null;
    const e = raw as Record<string, unknown>;
    if (typeof e.id !== "string" || !/^E\d{1,4}$/.test(e.id) || typeof e.text !== "string") return null;
    out.push({
      id: e.id,
      text: e.text.slice(0, MAX_ENTRY_CHARS),
      source: typeof e.source === "string" ? e.source.slice(0, 80) : "pasted",
      date: typeof e.date === "string" ? e.date.slice(0, 10) : null,
      private: e.private === true,
    });
  }
  return out;
}

export const parseMode = (v: unknown): Mode => (v === "team" ? "team" : "personal");
export const parseLang = (v: unknown): Language => (v === "hi" || v === "hinglish" ? v : "en");

/** Wraps a route handler with auth, JSON parsing, rate limiting and error mapping. */
export function protectedRoute(handler: (body: Record<string, unknown>) => Promise<NextResponse>) {
  return async (req: Request) => {
    const user = await requireUser();
    if (!user) return bad("Please sign in first.", 401);
    if (rateLimited(user)) return bad("Too many requests, slow down a little.", 429);
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return bad("Invalid JSON body.");
    }
    try {
      return await handler(body);
    } catch (err) {
      if (err instanceof GeminiError) return bad(err.message, err.status);
      if (err instanceof NothingToShareError) return bad(err.message);
      console.error(err);
      return bad("Something went wrong on our side.", 500);
    }
  };
}
