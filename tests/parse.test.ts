import { describe, expect, it } from "vitest";
import { buildEntries, extractDate, parseCsv, parseDocument } from "@/lib/parse";
import { SAMPLE_DOCS } from "@/lib/sample";

describe("extractDate", () => {
  it("reads ISO, D/M/Y and month names", () => {
    expect(extractDate("2026-03-04 incident")).toBe("2026-03-04");
    expect(extractDate("on 14/02/2026 we shipped")).toBe("2026-02-14");
    expect(extractDate("Mar 14, 2025 talk")).toBe("2025-03-14");
    expect(extractDate("nothing here")).toBeNull();
  });
  it("rejects impossible months", () => {
    expect(extractDate("2026-13-01")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("handles quotes, commas and escaped quotes", () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
    ]);
  });
});

describe("parseDocument", () => {
  it("turns CSV rows into dated records", () => {
    const rows = parseDocument("e.csv", "date,amount\n2026-01-15,4200\n2026-02-01,100");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ date: "2026-01-15", source: "e.csv" });
    expect(rows[0].text).toContain("amount: 4200");
  });
  it("reads calendar events", () => {
    const rows = parseDocument("c.ics", "BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20260512T090000\nSUMMARY:Talk\nEND:VEVENT\nEND:VCALENDAR");
    expect(rows).toEqual([{ source: "c.ics", date: "2026-05-12", text: "Calendar event: Talk" }]);
  });
  it("splits journal text by date lines", () => {
    const rows = parseDocument("j.md", "2026-01-01 start\n2026-02-01 middle");
    expect(rows.map((r) => r.date)).toEqual(["2026-01-01", "2026-02-01"]);
  });
  it("falls back to text for invalid JSON", () => {
    expect(parseDocument("x.json", "not json at all")).toHaveLength(1);
  });
});

describe("buildEntries", () => {
  it("assigns sequential IDs and keeps privacy flags", () => {
    const entries = buildEntries(SAMPLE_DOCS, new Set(["E2"]));
    expect(entries.length).toBeGreaterThan(20);
    expect(entries[0].id).toBe("E1");
    expect(entries.find((e) => e.id === "E2")?.private).toBe(true);
    expect(entries.find((e) => e.id === "E3")?.private).toBe(false);
  });
});
