import { describe, expect, it } from "vitest";
import { DEMO_EMAIL, DEMO_PASSWORD, checkCredentials, createSession, verifySession } from "@/lib/auth";
import { rateLimited } from "@/lib/api";

describe("auth", () => {
  it("accepts only the demo credentials", () => {
    expect(checkCredentials(DEMO_EMAIL.toUpperCase(), DEMO_PASSWORD)).toBe(true);
    expect(checkCredentials(DEMO_EMAIL, "wrong")).toBe(false);
  });
  it("verifies signed sessions and rejects tampering and expiry", () => {
    const token = createSession("a@b.c", 1000);
    expect(verifySession(token, 2000)).toBe("a@b.c");
    expect(verifySession(`${token}x`, 2000)).toBeNull();
    expect(verifySession(token, 1000 + 1000 * 60 * 60 * 9)).toBeNull();
    expect(verifySession(undefined)).toBeNull();
  });
  it("rate limits after 20 calls per minute", () => {
    const results = Array.from({ length: 21 }, () => rateLimited("test-user", 5000));
    expect(results.slice(0, 20).every((r) => !r)).toBe(true);
    expect(results[20]).toBe(true);
  });
});
