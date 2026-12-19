import { describe, expect, it } from "vitest";
import { DEFAULT_PRIVATE_CATEGORIES, isPrivateByDefault, publicEntries, redactAnalysis } from "@/lib/privacy";
import type { Analysis, Entry } from "@/lib/types";

const entries: Entry[] = [
  { id: "E1", source: "j", date: "2026-01-01", text: "public win", private: false },
  { id: "E2", source: "j", date: "2026-02-01", text: "therapy session", private: true },
];

const analysis: Analysis = {
  headline: "h",
  summary: "s",
  dataGaps: [],
  months: [
    { month: "2026-01", energy: 3, note: "", evidence: ["E1"] },
    { month: "2026-02", energy: -3, note: "", evidence: ["E2"] },
  ],
  patterns: [
    { title: "public", detail: "", evidence: ["E1"], confidence: "moderate" },
    { title: "uses private", detail: "", evidence: ["E1", "E2"], confidence: "moderate" },
    { title: "hidden by user", detail: "", evidence: ["E1"], confidence: "moderate", private: true },
  ],
  turningPoints: [],
  blindSpots: [],
};

describe("privacy", () => {
  it("drops private entries", () => {
    expect(publicEntries(entries).map((e) => e.id)).toEqual(["E1"]);
  });
  it("drops insights that rely on private evidence or were hidden", () => {
    const red = redactAnalysis(analysis, entries);
    expect(red.patterns.map((p) => p.title)).toEqual(["public"]);
    expect(red.months.map((m) => m.month)).toEqual(["2026-01"]);
    expect(JSON.stringify(red)).not.toContain("E2");
  });
});

describe("category notes and default privacy", () => {
  it("strips category notes that cite private records or have no evidence", () => {
    const red = redactAnalysis(
      {
        ...analysis,
        categoryNotes: [
          { category: "journal", headline: "public", detail: "", evidence: ["E1"], confidence: "moderate" },
          { category: "aiChats", headline: "private", detail: "", evidence: ["E2"], confidence: "moderate" },
          { category: "photos", headline: "nothing", detail: "", evidence: [], confidence: "thin" },
        ],
      },
      entries,
    );
    expect(red.categoryNotes?.map((n) => n.headline)).toEqual(["public"]);
  });

  it("treats AI chats and photos as private by default", () => {
    expect(DEFAULT_PRIVATE_CATEGORIES).toEqual(["aiChats", "photos"]);
    expect(isPrivateByDefault("photos")).toBe(true);
    expect(isPrivateByDefault("finance")).toBe(false);
    expect(isPrivateByDefault(undefined)).toBe(false);
  });
});
