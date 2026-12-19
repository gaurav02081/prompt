import { describe, expect, it } from "vitest";
import { computeStats } from "@/lib/dashboard";
import { normalizeChat } from "@/lib/normalize";
import { cleanPrivateWords, redactEntries, redactText } from "@/lib/privacy";
import { languageRule } from "@/lib/prompts";
import { buildSlides } from "@/lib/wrapped";
import type { Analysis, Entry } from "@/lib/types";

const known = new Set(["E1", "E2", "E3"]);

const entries: Entry[] = [
  { id: "E1", source: "journal.md", date: "2026-01-05", text: "Shipped onboarding with Priya, running daily", private: false },
  { id: "E2", source: "journal.md", date: "2026-02-10", text: "Therapy session about anxiety", private: true },
  { id: "E3", source: "spend.csv", date: "2026-02-12", text: "category: running shoes", private: false },
];

const analysis: Analysis = {
  headline: "A year of running",
  summary: "",
  dataGaps: [],
  months: [
    { month: "2026-01", energy: 4, note: "Great start with Priya", evidence: ["E1"] },
    { month: "2026-02", energy: -3, note: "Therapy month", evidence: ["E2"] },
  ],
  patterns: [{ title: "Running lifts mood", detail: "Seen twice", evidence: ["E1", "E3"], confidence: "moderate" }],
  turningPoints: [{ title: "Started therapy", detail: "", evidence: ["E2"], confidence: "thin", date: "2026-02-10" }],
  blindSpots: [],
};

describe("private words", () => {
  it("masks whole words case-insensitively and escapes regex characters", () => {
    expect(redactText("Met priya in Goa. Priyanka too.", ["Priya", "goa"])).toBe("Met [private] in [private]. Priyanka too.");
    expect(redactText("cost (approx) $5", ["(approx)"])).toContain("cost");
  });
  it("cleans the word list", () => {
    expect(cleanPrivateWords([" Goa ", "goa", "x", 5, "Goa"])).toEqual(["Goa", "goa"]);
    expect(cleanPrivateWords("nope")).toEqual([]);
  });
  it("redacts entries without mutating the input", () => {
    const out = redactEntries(entries, ["Priya"]);
    expect(out[0].text).toContain("[private]");
    expect(entries[0].text).toContain("Priya");
  });
});

describe("challenge verdicts", () => {
  it("keeps a valid withdraw verdict", () => {
    const r = normalizeChat({ verdict: "withdrawn", answer: "Not supported", revision: { kind: "blindSpots", index: 1 } }, known);
    expect(r.verdict).toBe("withdrawn");
    expect(r.withdraw).toEqual({ kind: "blindSpots", index: 1 });
    expect(r.revision).toBeNull();
  });
  it("keeps a kept verdict with a target", () => {
    expect(
      normalizeChat({ verdict: "kept", answer: "Holds", evidence: ["E1"], revision: { kind: "patterns", index: 0 } }, known).verdict,
    ).toBe("kept");
  });
  it("degrades incomplete verdicts to a plain answer", () => {
    expect(normalizeChat({ verdict: "revised", answer: "x" }, known).verdict).toBe("answer");
    expect(normalizeChat({ verdict: "withdrawn", answer: "x", revision: { kind: "patterns", index: -1 } }, known).withdraw).toBeNull();
    expect(normalizeChat({ verdict: "hack", answer: "x" }, known).verdict).toBe("answer");
  });
});

describe("language", () => {
  it("asks for Hindi or Hinglish output while keeping JSON keys in English", () => {
    expect(languageRule("hi")).toMatch(/Devanagari/);
    expect(languageRule("hinglish")).toMatch(/Hinglish/);
    expect(languageRule("en")).toMatch(/English/);
  });
});

describe("dashboard stats", () => {
  it("summarises records, energy and coverage", () => {
    const s = computeStats(entries, analysis);
    expect(s.records).toBe(3);
    expect(s.privateRecords).toBe(1);
    expect(s.avgEnergy).toBe(0.5);
    expect(s.bestMonth).toEqual({ month: "2026-01", energy: 4 });
    expect(s.worstMonth).toEqual({ month: "2026-02", energy: -3 });
    expect(s.evidenceCoverage).toBe(100);
    expect(s.sources[0]).toEqual({ name: "journal.md", count: 2 });
    expect(s.topThemes.map((t) => t.word)).not.toContain("therapy");
  });
  it("works before analysis", () => {
    expect(computeStats([], null)).toMatchObject({ records: 0, avgEnergy: null, evidenceCoverage: 0 });
  });
});

describe("Wrapped slides", () => {
  it("never include private records, private-based insights or private words", () => {
    const text = JSON.stringify(buildSlides(entries, analysis, null, null, ["Priya"]));
    expect(text).not.toMatch(/therapy/i);
    expect(text).not.toContain("Priya");
    expect(text).toContain("Running lifts mood");
    expect(text).toContain("January");
  });
});
