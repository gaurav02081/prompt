import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_TTL_MS, checkCredentials, createSession } from "@/lib/auth";
import { errorResponse } from "@/lib/api";
import { rateLimited } from "@/lib/rateLimit";
import { loginRequest } from "@/lib/schemas";

/** Brute-force protection: at most 10 sign-in attempts per IP per minute. */
const LOGIN_LIMIT = 10;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(`login:${ip}`, Date.now(), LOGIN_LIMIT)) return errorResponse("Too many attempts, wait a minute.", 429);

  const { email, password } = loginRequest.parse(await req.json().catch(() => ({})));
  if (!checkCredentials(email, password)) return errorResponse("Email or password is incorrect.", 401);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSession(email.trim().toLowerCase()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
  return res;
}
