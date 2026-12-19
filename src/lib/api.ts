import "server-only";
import { cookies } from "next/headers";
import { NextResponse, connection } from "next/server";
import type { z } from "zod";
import { SESSION_COOKIE, verifySession } from "./auth";
import { GeminiError } from "./gemini";
import { rateLimited } from "./rateLimit";
import { describeIssue } from "./schemas";
import { NothingToShareError } from "./service";

export { rateLimited } from "./rateLimit";

/** Returns the signed-in user's email, or null. */
export async function requireUser(): Promise<string | null> {
  await connection(); // session expiry depends on the current time: always evaluate per request
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

export function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Maps known domain errors to HTTP responses; anything else is logged and hidden from the client. */
function toErrorResponse(err: unknown) {
  if (err instanceof GeminiError) return errorResponse(err.message, err.status);
  if (err instanceof NothingToShareError) return errorResponse(err.message);
  console.error("[api] unexpected error", err);
  return errorResponse("Something went wrong on our side.", 500);
}

/**
 * Builds a POST handler that signs in the user, rate-limits, parses and validates the JSON body
 * with `schema`, then calls `handler` with fully typed input. One place for all cross-cutting concerns.
 */
export function protectedRoute<S extends z.ZodType>(schema: S, handler: (input: z.output<S>) => Promise<unknown>) {
  return async (req: Request): Promise<NextResponse> => {
    const user = await requireUser();
    if (!user) return errorResponse("Please sign in first.", 401);
    if (rateLimited(user)) return errorResponse("Too many requests, slow down a little.", 429);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse("Invalid JSON body.");
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return errorResponse(describeIssue(parsed.error));

    try {
      return NextResponse.json(await handler(parsed.data));
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}
