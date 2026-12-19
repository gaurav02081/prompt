import { describe, expect, it } from "vitest";
import { cleanEvidence, normalizeAnalysis, normalizeChat, normalizeInsight, normalizeStory } from "@/lib/normalize";

const known = new Set(["E1", "E2", "E3"]);

describe("honesty guards", () => {
  it("removes invented evidence IDs", () => {
    expect(cleanEvidence(["E1", "E99", "e2", "E1"], known)).toEqual(["E1", "E2"]);
  });
  it("downgrades confidence when evidence is missing or single", () => {
    expect(normalizeInsight({ title: "t", evidence: ["E77"], confidence: "strong" }, known)).toMatchObject({
      confidence: "thin",
      evidence: [],
    });
    expect(normalizeInsight({ title: "t", evidence: ["E1"], confidence: "strong" }, known)?.confidence).toBe("moderate");
    expect(normalizeInsight({ title: "t", evidence: ["E1", "E2", "E3"], confidence: "strong" }, known)?.confidence).toBe("strong");
  });
  it("adds a caveat when there is no evidence", () => {
    expect(normalizeInsight({ title: "t", evidence: [] }, known)?.caveat).toMatch(/No direct evidence/);
  });
  it("drops untitled insights and clamps month energy", () => {
    const a = normalizeAnalysis(
      { patterns: [{ detail: "no title" }], months: [{ month: "2026-01", energy: 42 }, { month: "bad" }] },
      known,
    );
    expect(a.patterns).toEqual([]);
    expect(a.months).toEqual([{ month: "2026-01", energy: 5, note: "", evidence: [] }]);
  });
  it("tolerates garbage input", () => {
    expect(normalizeAnalysis(null, known).headline).toBe("Your year in review");
    expect(normalizeChat("oops", known)).toMatchObject({ confidence: "thin", revision: null });
  });
  it("only accepts valid revisions", () => {
    const ok = normalizeChat(
      {
        verdict: "revised",
        answer: "a",
        evidence: ["E1"],
        revision: { kind: "patterns", index: 0, insight: { title: "new", evidence: ["E1", "E2"] } },
      },
      known,
    );
    expect(ok.revision?.insight.title).toBe("new");
    const bad = normalizeChat({ answer: "a", revision: { kind: "hack", index: 0, insight: { title: "x" } } }, known);
    expect(bad.revision).toBeNull();
  });
  it("scrubs evidence IDs from the public story", () => {
    expect(normalizeStory({ title: "Year", paragraphs: ["I ran a lot (E4, E6) [E5]."] }).paragraphs[0]).toBe("I ran a lot.");
  });
});

describe("category notes", () => {
  it("keeps one note per known category with real evidence and honest confidence", () => {
    const out = normalizeAnalysis(
      {
        categoryNotes: [
          { category: "finance", headline: "Food spend peaks in exam months", evidence: ["E1", "E99"], confidence: "strong" },
          { category: "finance", headline: "duplicate", evidence: ["E2"], confidence: "moderate" },
          { category: "crypto", headline: "invented category", evidence: ["E1"] },
          { category: "screenTime", headline: "Phone time is a guess", evidence: [], confidence: "strong" },
          { category: "calendar", headline: "", evidence: ["E1"] },
        ],
      },
      known,
    );
    expect(out.categoryNotes).toEqual([
      { category: "finance", headline: "Food spend peaks in exam months", detail: "", evidence: ["E1"], confidence: "moderate" },
      { category: "screenTime", headline: "Phone time is a guess", detail: "", evidence: [], confidence: "thin" },
    ]);
    expect(normalizeAnalysis({}, known).categoryNotes).toEqual([]);
  });
});
