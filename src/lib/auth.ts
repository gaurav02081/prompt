import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "yw_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

export const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "demo@yearwise.app";
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Review2026!";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (16+ chars)");
  return "local-dev-secret-change-me";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkCredentials(email: string, password: string): boolean {
  return safeEqual(email.trim().toLowerCase(), DEMO_EMAIL.toLowerCase()) && safeEqual(password, DEMO_PASSWORD);
}

export function createSession(email: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ sub: email, exp: now + SESSION_TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySession(token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEqual(sign(payload), sig)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string; exp: number };
    return typeof exp === "number" && exp > now ? sub : null;
  } catch {
    return null;
  }
}
