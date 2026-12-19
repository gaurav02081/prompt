import { describe, expect, it } from "vitest";
import { computeCategoryStats, computeStats } from "@/lib/dashboard";
import type { Entry } from "@/lib/types";

const rec = (id: string, partial: Partial<Entry>): Entry => ({
  id,
  source: "test",
  date: null,
  text: "",
  private: false,
  ...partial,
});

const entries: Entry[] = [
  rec("E1", { category: "finance", date: "2026-02-10", amount: -450.4, label: "Swiggy", text: "Paid to Swiggy" }),
  rec("E2", { category: "finance", date: "2026-01-05", amount: -1200, label: "Amazon", text: "Paid to Amazon" }),
  rec("E3", { category: "finance", date: "2026-01-20", amount: 50000, label: "Employer", text: "Salary credited" }),
  rec("E4", { category: "finance", date: "2026-02-11", amount: -300, label: "Swiggy" }),
  rec("E5", { category: "finance", date: null, amount: -100, label: "Chai stall" }),
  rec("E6", { category: "screenTime", date: "2026-03-01", minutes: 200, label: "Instagram" }),
  rec("E7", { category: "screenTime", date: "2026-01-01", minutes: 90, label: "YouTube" }),
  rec("E8", { category: "calendar", date: "2026-01-09", minutes: 60, text: "Team standup" }),
  rec("E9", { category: "photos", date: "2026-05-02", text: "IMG_001.jpg" }),
  rec("E10", { category: "aiChats", date: "2026-04-01", text: "Debugging react hooks with ChatGPT" }),
  rec("E11", { category: "aiChats", date: "2026-04-02", text: "More react hooks questions" }),
  rec("E12", { category: "aiChats", date: "2026-04-03", text: "secret salary negotiation", private: true }),
  rec("E13", { date: "2026-06-01", text: "Felt calm after the trip" }),
];

describe("computeCategoryStats", () => {
  const s = computeCategoryStats(entries);

  it("splits spent and received by the sign of the amount, rounded to rupees", () => {
    expect(s.finance.spent).toBe(2050);
    expect(s.finance.received).toBe(50000);
    expect(s.finance.transactions).toBe(5);
  });

  it("ranks merchants by spend and ignores money received", () => {
    expect(s.finance.topMerchants[0]).toEqual({ label: "Amazon", spent: 1200, count: 1 });
    expect(s.finance.topMerchants[1]).toEqual({ label: "Swiggy", spent: 750, count: 2 });
    expect(s.finance.topMerchants.map((m) => m.label)).not.toContain("Employer");
  });

  it("groups by month in ascending order and leaves undated records out of byMonth only", () => {
    expect(s.finance.byMonth).toEqual([
      { month: "2026-01", spent: 1200, received: 50000 },
      { month: "2026-02", spent: 750, received: 0 },
    ]);
    expect(s.screenTime.byMonth.map((m) => m.month)).toEqual(["2026-01", "2026-03"]);
  });

  it("totals screen time, calendar, photos and chats", () => {
    expect(s.screenTime.totalMinutes).toBe(290);
    expect(s.screenTime.topApps[0]).toEqual({ label: "Instagram", minutes: 200 });
    expect(s.calendar).toEqual({ events: 1, totalMinutes: 60, byMonth: [{ month: "2026-01", events: 1 }] });
    expect(s.photos.count).toBe(1);
    expect(s.aiChats.count).toBe(3);
    expect(s.aiChats.byMonth).toEqual([{ month: "2026-04", count: 3 }]);
  });

  it("reads AI chat topics from public chats only", () => {
    const words = s.aiChats.topTopics.map((t) => t.word);
    expect(words.slice(0, 2).sort()).toEqual(["hooks", "react"]);
    expect(words).not.toContain("salary");
    expect(s.aiChats.topTopics.length).toBeLessThanOrEqual(8);
  });

  it("counts an uncategorised record as journal", () => {
    expect(s.counts.journal).toBe(1);
    expect(s.counts.finance).toBe(5);
    expect(s.counts.productivity).toBe(0);
  });

  it("returns zeros and empty lists for no records", () => {
    const empty = computeCategoryStats([]);
    expect(empty.finance).toEqual({ spent: 0, received: 0, transactions: 0, byMonth: [], topMerchants: [] });
    expect(empty.screenTime.topApps).toEqual([]);
    expect(empty.aiChats.topTopics).toEqual([]);
    expect(Object.values(empty.counts).every((n) => n === 0)).toBe(true);
  });

  it("is exposed on computeStats for the dashboard", () => {
    expect(computeStats(entries, null).categories.finance.spent).toBe(2050);
  });
});

describe("dashboard honesty fixes", () => {
  const e = (id: string, over: Partial<Entry>): Entry => ({ id, source: "s", date: "2026-03-01", text: "", private: false, ...over });
  it("does not count savings or SIP transfers as spending", () => {
    const stats = computeCategoryStats([
      e("E1", { category: "finance", amount: -500, label: "SWIGGY", text: "Paid to SWIGGY" }),
      e("E2", { category: "finance", amount: -10000, label: "Transfer to savings", text: "Transfer to savings" }),
      e("E3", { category: "finance", amount: -5000, label: "Mutual fund SIP", text: "SIP" }),
    ]);
    expect(stats.finance.spent).toBe(500);
    expect(stats.finance.topMerchants.map((m) => m.label)).toEqual(["SWIGGY"]);
  });
  it("takes themes from free text, not CSV column names", () => {
    const stats = computeStats(
      [
        e("E1", { category: "finance", text: "Date: 2026-03-01; Transaction Details: Swiggy; Amount: 450" }),
        e("E2", { category: "journal", text: "Running again, running feels great" }),
      ],
      null,
    );
    expect(stats.topThemes.map((t) => t.word)).toContain("running");
    expect(stats.topThemes.map((t) => t.word)).not.toContain("transaction");
  });
});
