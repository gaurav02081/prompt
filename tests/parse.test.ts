import { describe, expect, it } from "vitest";
import { MAX_ENTRIES, buildEntries, extractDate, fairShares, parseCsv, parseDocument } from "@/lib/parse";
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
    expect(rows).toEqual([{ source: "c.ics", date: "2026-05-12", text: "Calendar event: Talk", category: "calendar" }]);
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

describe("categories, amounts and labels", () => {
  it("reads PhonePe-style CSV with DEBIT / CREDIT signs and merchant labels", () => {
    const csv = 'Date,Transaction Details,Type,Amount\n2026-03-12,Paid to SWIGGY,DEBIT,"₹1,250"\n2026-03-13,Received from Rahul,CREDIT,500';
    const rows = parseDocument("statement.csv", csv);
    expect(rows[0]).toMatchObject({ category: "finance", amount: -1250, label: "SWIGGY", date: "2026-03-12" });
    expect(rows[1]).toMatchObject({ category: "finance", amount: 500, label: "Rahul" });
  });

  it("reads screen-time CSV with Minutes or Usage columns", () => {
    const rows = parseDocument("usage.csv", "Date,App,Minutes\n2026-04-01,Instagram,95");
    expect(rows[0]).toMatchObject({ category: "screenTime", minutes: 95, label: "Instagram" });
    const usage = parseDocument("export.csv", "Date,App,Usage\n2026-04-02,YouTube,2h 15m", "screenTime");
    expect(usage[0]).toMatchObject({ category: "screenTime", minutes: 135, label: "YouTube" });
  });

  it("uses the upload slot over detection, except the journal slot", () => {
    expect(parseDocument("notes.txt", "went for a walk", "photos")[0].category).toBe("photos");
    expect(parseDocument("notes.txt", "Paid to Zomato ₹300", "journal")[0]).toMatchObject({
      category: "finance",
      amount: -300,
      label: "Zomato",
    });
    expect(parseDocument("notes.txt", "Instagram 3h 20m")[0]).toMatchObject({ category: "screenTime", minutes: 200, label: "Instagram" });
  });

  it("computes calendar minutes from DTSTART and DTEND", () => {
    const ics = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20260512T090000Z\nDTEND:20260512T103000Z\nSUMMARY:Standup\nEND:VEVENT";
    expect(parseDocument("work.ics", ics)[0]).toMatchObject({ category: "calendar", minutes: 90 });
  });

  it("maps extracted rows directly, keeping their categories", () => {
    const doc = JSON.stringify({
      kind: "yearwise-extract",
      rows: [
        { date: "2026-02-01", text: "Paid to Uber DEBIT ₹220", category: "finance" },
        { date: null, text: "Beach at sunset", category: "photos" },
      ],
    });
    const rows = parseDocument("PhonePe.pdf", doc, "finance");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ category: "finance", amount: -220, label: "Uber" });
    expect(rows[1]).toMatchObject({ category: "photos", date: null });
  });

  it("reads ChatGPT exports before the generic JSON path", () => {
    const chat = [{ name: "Trip plan", created_at: "2026-06-10T08:00:00Z", chat_messages: [{ sender: "human", text: "Plan Goa" }] }];
    const [row] = parseDocument("conversations.json", JSON.stringify(chat));
    expect(row).toMatchObject({ category: "aiChats", date: "2026-06-10" });
    expect(row.text).toContain("Plan Goa");
  });
});

describe("fair capping", () => {
  it("lets small sources keep everything and splits the rest", () => {
    expect(fairShares([10, 1000, 1000], 400)).toEqual([10, 195, 195]);
    expect(fairShares([5, 5], 400)).toEqual([5, 5]);
  });

  it("stops one huge source from starving the others", () => {
    const huge = Array.from({ length: 1000 }, (_, i) => `2026-01-01,line ${i}`).join("\n");
    const entries = buildEntries([
      { name: "huge.csv", content: `date,note\n${huge}` },
      { name: "journal.md", content: "2026-05-01 a calm day" },
    ]);
    expect(entries).toHaveLength(MAX_ENTRIES);
    expect(entries.some((e) => e.source === "journal.md")).toBe(true);
  });
});

describe("private by default", () => {
  const docs = [
    { name: "journal.md", content: "2026-01-01 a run" },
    { name: "notes.txt", content: "2026-03-01 beach day", category: "photos" as const },
  ];

  it("makes AI chats and photos private unless explicitly made public", () => {
    const entries = buildEntries(docs);
    expect(entries.map((e) => e.private)).toEqual([false, true]);
    expect(buildEntries(docs, new Set(), new Set(["E2"]))[1].private).toBe(false);
  });
});
