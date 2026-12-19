import { describe, expect, it } from "vitest";
import {
  INITIAL_STATE,
  filterEntries,
  markPrivateMatches,
  parseWordList,
  persistable,
  readSavedState,
  toggleSourcePrivacy,
  workspaceReducer,
  type WorkspaceState,
} from "@/lib/workspace";
import { analysis, entries, insight, reply } from "./fixtures/data";

const story = { title: "t", paragraphs: [], highlights: [] };
const plan = { intention: "i", quarters: [], stopDoing: [], risks: [] };
const analysed: WorkspaceState = { ...INITIAL_STATE, hydrated: true, entries, analysis, plan, story };

describe("workspaceReducer", () => {
  it("hydrates saved state and marks the workspace hydrated", () => {
    const next = workspaceReducer(INITIAL_STATE, { type: "hydrate", saved: { lang: "hi", entries } });
    expect(next).toMatchObject({ lang: "hi", entries, hydrated: true });
  });

  it("new sources reset every AI result", () => {
    const next = workspaceReducer(analysed, { type: "setSources", docs: [], entries: [] });
    expect(next).toMatchObject({ analysis: null, plan: null, story: null, chat: [] });
  });

  it("privacy changes invalidate the story only", () => {
    const next = workspaceReducer(analysed, { type: "togglePrivate", id: "E1" });
    expect(next.entries[0].private).toBe(true);
    expect(next.story).toBeNull();
    expect(next.plan).toBe(plan);
    expect(workspaceReducer(analysed, { type: "setPrivateWords", value: "Goa" }).story).toBeNull();
  });

  it("editing an insight invalidates the plan and the story", () => {
    const next = workspaceReducer(analysed, { type: "updateInsight", kind: "patterns", index: 0, insight: insight("New") });
    expect(next.analysis?.patterns[0].title).toBe("New");
    expect(next).toMatchObject({ plan: null, story: null });
  });

  it("appends an insight when the index is out of range", () => {
    const next = workspaceReducer(analysed, { type: "updateInsight", kind: "blindSpots", index: 9, insight: insight("Gap") });
    expect(next.analysis?.blindSpots.map((i) => i.title)).toEqual(["Gap"]);
  });

  it("applies a revision from chat and marks the turn applied", () => {
    const revision = { kind: "patterns" as const, index: 0, insight: insight("Running lifts mood, mostly in winter") };
    const state = { ...analysed, chat: [{ role: "assistant" as const, text: "x", reply: reply({ verdict: "revised", revision }) }] };
    const next = workspaceReducer(state, { type: "applyRevision", turnIndex: 0 });
    expect(next.analysis?.patterns[0].title).toBe("Running lifts mood, mostly in winter");
    expect(next.chat[0].applied).toBe(true);
  });

  it("withdraws an insight from chat", () => {
    const state = {
      ...analysed,
      chat: [
        { role: "assistant" as const, text: "x", reply: reply({ verdict: "withdrawn", withdraw: { kind: "turningPoints", index: 0 } }) },
      ],
    };
    const next = workspaceReducer(state, { type: "withdrawInsight", turnIndex: 0 });
    expect(next.analysis?.turningPoints).toEqual([]);
    expect(next.chat[0].applied).toBe(true);
  });

  it("ignores revision and withdraw actions without a matching reply", () => {
    expect(workspaceReducer(analysed, { type: "applyRevision", turnIndex: 3 })).toBe(analysed);
    expect(workspaceReducer(analysed, { type: "withdrawInsight", turnIndex: 0 })).toBe(analysed);
    expect(workspaceReducer(INITIAL_STATE, { type: "updateInsight", kind: "patterns", index: 0, insight: insight("x") })).toBe(
      INITIAL_STATE,
    );
  });

  it("reset keeps language and mode preferences", () => {
    const next = workspaceReducer({ ...analysed, lang: "hinglish", mode: "team" }, { type: "reset" });
    expect(next).toMatchObject({ lang: "hinglish", mode: "team", entries: [], analysis: null, hydrated: true });
  });
});

describe("workspace helpers", () => {
  it("toggles a whole source private, then public again", () => {
    const once = toggleSourcePrivacy(entries, "journal.md");
    expect(once.filter((e) => e.source === "journal.md").every((e) => e.private)).toBe(true);
    expect(once.find((e) => e.id === "E3")?.private).toBe(false);
    expect(
      toggleSourcePrivacy(once, "journal.md")
        .filter((e) => e.source === "journal.md")
        .some((e) => e.private),
    ).toBe(false);
  });

  it("parses the private-word field", () => {
    expect(parseWordList(" Priya, , x, Goa ,")).toEqual(["Priya", "Goa"]);
  });

  it("marks records private by case-insensitive match", () => {
    expect(markPrivateMatches(entries, ["PRIYA"]).find((e) => e.id === "E1")?.private).toBe(true);
    expect(markPrivateMatches(entries, [])).toBe(entries);
  });

  it("filters records by id, text or source", () => {
    expect(filterEntries(entries, "spend").map((e) => e.id)).toEqual(["E3"]);
    expect(filterEntries(entries, "e2").map((e) => e.id)).toEqual(["E2"]);
    expect(filterEntries(entries, "  ")).toBe(entries);
  });

  it("never persists the hydrated flag", () => {
    expect(persistable(analysed)).not.toHaveProperty("hydrated");
  });

  it("reads saved state defensively", () => {
    expect(readSavedState(null)).toEqual({});
    expect(readSavedState("{not json")).toEqual({});
    expect(readSavedState("[1,2]")).toEqual({});
    expect(readSavedState(JSON.stringify({ entries: "bad", lang: "hi" }))).toMatchObject({ entries: [], docs: [], chat: [], lang: "hi" });
  });
});
