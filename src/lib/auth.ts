import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "yw_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

export const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "demo@yearwise.app";
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Review2026!";

const SCRYPT_KEY_LENGTH = 32;

/** Hashes a password with scrypt and a random salt, as "salt:hash" in hex. */
export function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  return `${salt}:${scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString("hex")}`;
}

/** Checks a password against a "salt:hash" string in constant time. */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, SCRYPT_KEY_LENGTH);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/**
 * The demo account's password hash. Production can set DEMO_PASSWORD_HASH (from `hashPassword`);
 * otherwise it is derived once at startup, so only the hash is ever compared at sign-in.
 */
const demoPasswordHash = process.env.DEMO_PASSWORD_HASH ?? hashPassword(DEMO_PASSWORD);

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (16+ chars)");
  return "local-dev-secret-change-me";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** Constant-time string comparison, so response timing never leaks how much of a secret matched. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Demo-only single account: constant-time email check, scrypt password check (always run, so timing is uniform). */
export function checkCredentials(email: string, password: string): boolean {
  const emailOk = safeEqual(email.trim().toLowerCase(), DEMO_EMAIL.toLowerCase());
  const passwordOk = verifyPassword(password, demoPasswordHash);
  return emailOk && passwordOk;
}

/** Creates a stateless session token: base64url(JSON payload) + "." + HMAC-SHA256 signature. */
export function createSession(email: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ sub: email, exp: now + SESSION_TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Returns the session subject if the signature is valid and the token has not expired. */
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
