import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/categories";
import { parseChatExport } from "@/lib/chatImport";
import { buildEntries } from "@/lib/parse";
import { SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES } from "@/lib/sample";
import type { Analysis } from "@/lib/types";
import { buildSlides } from "@/lib/wrapped";

const doc = (name: string) => SAMPLE_DOCS.find((d) => d.name === name)!;

describe("sample year", () => {
  it("covers every life category", () => {
    const covered = new Set(SAMPLE_DOCS.map((d) => d.category));
    for (const c of CATEGORIES) expect(covered.has(c)).toBe(true);
  });

  it("has a PhonePe statement with DEBIT and CREDIT rows across the year", () => {
    const lines = doc("PhonePe_Statement_2026.csv").content.split("\n");
    expect(lines[0]).toBe("Date,Transaction Details,Type,Amount");
    expect(lines.filter((l) => l.includes(",DEBIT,")).length).toBeGreaterThan(20);
    expect(lines.filter((l) => l.includes(",CREDIT,")).length).toBeGreaterThanOrEqual(10);
    expect(lines.some((l) => l.startsWith("2026-07") && /Goa/.test(l))).toBe(true);
  });

  it("has monthly screen time for every app", () => {
    const lines = doc("screen-time-2026.csv").content.split("\n");
    expect(lines[0]).toBe("Date,App,Minutes");
    expect(lines).toHaveLength(1 + 12 * 6);
    expect(lines).toContain("2026-03,Slack,5460");
  });

  it("ships a ChatGPT export that parseChatExport understands", () => {
    const chats = parseChatExport(doc("conversations.json").content, "conversations.json");
    expect(chats).toHaveLength(4);
    expect(chats?.[0]).toMatchObject({ date: "2026-03-16", category: "aiChats" });
    expect(chats?.map((c) => c.text).join(" ")).toContain("Goa itinerary");
  });

  it("stores photos as an ExtractedDoc", () => {
    const photos = JSON.parse(doc("google-photos-2026").content);
    expect(photos.kind).toBe("yearwise-extract");
    expect(photos.rows.length).toBeGreaterThanOrEqual(12);
  });

  it("private matches still hit sample records", () => {
    const all = SAMPLE_DOCS.map((d) => d.content).join("\n");
    for (const m of SAMPLE_PRIVATE_MATCHES) expect(all).toContain(m);
  });
});

describe("Wrapped category slides from the sample year", () => {
  it("show money and screen time, but never private photos or private words", () => {
    const entries = buildEntries(SAMPLE_DOCS);
    const analysis: Analysis = {
      headline: "A year",
      summary: "",
      months: [],
      patterns: [],
      turningPoints: [],
      blindSpots: [],
      dataGaps: [],
    };
    const slides = buildSlides(entries, analysis, null, null, ["Swiggy"]);
    const text = JSON.stringify(slides);
    expect(text).toContain("This year you spent");
    expect(text).toContain("Your most-used app");
    expect(text).not.toContain("Swiggy");
    const photosPublic = entries.some((e) => e.category === "photos" && !e.private);
    expect(text.includes("Memories captured")).toBe(photosPublic);
  });
});
