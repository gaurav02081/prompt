import { describe, expect, it } from "vitest";
import { analyzeRequest, chatRequest, describeIssue, loginRequest, storyRequest } from "@/lib/schemas";
import { analysis, entries } from "./fixtures/data";

describe("request schemas", () => {
  it("accepts valid input and falls back to safe defaults", () => {
    const out = analyzeRequest.parse({ entries, mode: "hack", lang: 42 });
    expect(out.mode).toBe("personal");
    expect(out.lang).toBe("en");
    expect(out.entries).toHaveLength(3);
  });

  it("rejects malformed record IDs and empty data with a friendly message", () => {
    const bad = analyzeRequest.safeParse({ entries: [{ id: "X1", text: "hi" }] });
    expect(bad.success).toBe(false);
    const empty = analyzeRequest.safeParse({ entries: [] });
    expect(!empty.success && describeIssue(empty.error)).toMatch(/at least one record/);
  });

  it("caps record text and source length", () => {
    const out = analyzeRequest.parse({ entries: [{ id: "E1", text: "a".repeat(5000), source: "s".repeat(500) }] });
    expect(out.entries[0].text.length).toBe(600);
    expect(out.entries[0].source.length).toBe(80);
    expect(out.entries[0]).toMatchObject({ private: false, date: null });
  });

  it("re-normalizes a client-supplied analysis against the submitted records", () => {
    const tampered = { ...analysis, patterns: [{ title: "Fake", detail: "", evidence: ["E99"], confidence: "strong" }] };
    const out = chatRequest.parse({ entries, analysis: tampered, question: " Why? " });
    expect(out.question).toBe("Why?");
    expect(out.analysis.patterns[0]).toMatchObject({ evidence: [], confidence: "thin" });
    expect(out.history).toEqual([]);
  });

  it("requires a question for chat", () => {
    const res = chatRequest.safeParse({ entries, analysis, question: "   " });
    expect(!res.success && describeIssue(res.error)).toBe("Type a question first.");
  });

  it("cleans private words for the story", () => {
    expect(storyRequest.parse({ entries, analysis, privateWords: [" Goa ", "x", 3] }).privateWords).toEqual(["Goa"]);
  });

  it("never throws on odd login bodies", () => {
    expect(loginRequest.parse({ email: 5 })).toEqual({ email: "", password: "" });
  });
});

describe("category fields and extract requests", () => {
  const base = { id: "E1", text: "t", source: "s", date: null, private: false };

  it("keeps valid category, amount, minutes and label and drops bad ones", async () => {
    const { entrySchema } = await import("@/lib/schemas");
    expect(entrySchema.parse({ ...base, category: "finance", amount: -450, minutes: 30, label: "SWIGGY" })).toMatchObject({
      category: "finance",
      amount: -450,
      minutes: 30,
      label: "SWIGGY",
    });
    const bad = entrySchema.parse({ ...base, category: "crypto", amount: "lots", minutes: 999_999, label: "x".repeat(81) });
    expect(bad.category).toBeUndefined();
    expect(bad).toMatchObject({ amount: null, minutes: null, label: null });
  });

  it("validates extract requests", async () => {
    const { extractRequest } = await import("@/lib/schemas");
    const ok = extractRequest.parse({ fileName: "PhonePe.pdf", mimeType: "application/pdf", data: "JVBERi0=" });
    expect(ok.category).toBe("journal");
    expect(extractRequest.safeParse({ fileName: "a.exe", mimeType: "application/x-msdownload", data: "AA==" }).success).toBe(false);
    expect(extractRequest.safeParse({ fileName: "a.png", mimeType: "image/png", data: "not base64!" }).success).toBe(false);
    expect(extractRequest.safeParse({ fileName: "a.png", mimeType: "image/png", data: "A".repeat(4_000_001) }).success).toBe(false);
    expect(extractRequest.parse({ fileName: "a.png", mimeType: "image/png", data: "AA==", category: "nope" }).category).toBe("journal");
  });
});

describe("profile", () => {
  it("is optional and clipped to 2000 characters", () => {
    expect(analyzeRequest.parse({ entries }).profile).toBe("");
    expect(analyzeRequest.parse({ entries, profile: 42 }).profile).toBe("");
    expect(analyzeRequest.parse({ entries, profile: `  ${"x".repeat(5000)}` }).profile).toHaveLength(2000);
    expect(chatRequest.parse({ entries, analysis, question: "q", profile: "Name: Gaurav" }).profile).toBe("Name: Gaurav");
  });
});
