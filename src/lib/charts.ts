/** Pure helpers that shape dashboard numbers for charts. No React, so they are unit tested directly. */
import { CATEGORIES, type Category } from "./categories";
import type { CategoryStats } from "./dashboard";
import type { Entry, MonthScore } from "./types";

const SPEND_RULES: [string, RegExp][] = [
  ["Rent & home", /\b(rent|maintenance|society)\b/],
  ["Subscriptions", /\b(netflix|spotify|prime|hotstar|youtube premium|subscription)\b/],
  ["Food & dining", /\b(swiggy|zomato|restaurant|cafe|dinner|food|dominos|blinkit|zepto|grocery|groceries)\b/],
  ["Travel", /\b(uber|ola|rapido|irctc|flight|indigo|air|air ?india|airlines?|airport|airasia|hotel|makemytrip|petrol|fuel)\b/],
  ["Shopping", /\b(amazon|flipkart|myntra|ajio|meesho)\b/],
  ["Bills & utilities", /\b(electricity|recharge|jio|airtel|broadband|wifi|gas|water|bill)\b/],
  ["Health & fitness", /\b(gym|cult\w*|pharmacy|hospital|doctor|medic\w*)\b/],
];

/** Spend type for a transaction from its merchant label first, then its text. Unknown merchants are "Other". */
export function spendType(label: string | null | undefined, text = ""): string {
  for (const source of [label ?? "", text]) {
    const s = source.toLowerCase();
    for (const [type, pattern] of SPEND_RULES) if (pattern.test(s)) return type;
  }
  return "Other";
}

/** Minutes per month for each top app plus "Other" (everything else, unlabelled included), months ascending. */
export function appMonthRows(appMonths: Map<string, Map<string, number>>, top: string[]) {
  return [...appMonths]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, row]) => {
      const out: { month: string } & Record<string, number | string> = { month };
      for (const app of top) out[app] = Math.round(row.get(app) ?? 0);
      out.Other = Math.round([...row].reduce((sum, [app, m]) => (top.includes(app) ? sum : sum + m), 0));
      return out;
    });
}

/** Every month from the first to the last given month ("YYYY-MM"), inclusive, so gaps stay visible. */
export function monthRange(months: Iterable<string>): string[] {
  const sorted = [...new Set(months)].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  if (sorted.length === 0) return [];
  const out: string[] = [];
  let [y, m] = sorted[0].split("-").map(Number);
  const last = sorted[sorted.length - 1];
  for (let guard = 0; guard < 240; guard++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push(key);
    if (key >= last) break;
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

export interface Coverage {
  months: string[];
  rows: { category: Category; counts: number[] }[];
  max: number;
}

/** Record counts per category × month, for categories that have dated records. Undated records are left out. */
export function computeCoverage(entries: Entry[]): Coverage {
  const cells = new Map<Category, Map<string, number>>();
  for (const e of entries) {
    if (!e.date) continue;
    const category = e.category ?? "journal";
    const row = cells.get(category) ?? new Map<string, number>();
    row.set(e.date.slice(0, 7), (row.get(e.date.slice(0, 7)) ?? 0) + 1);
    cells.set(category, row);
  }
  const months = monthRange([...cells.values()].flatMap((r) => [...r.keys()]));
  const rows = CATEGORIES.filter((c) => cells.has(c)).map((category) => ({
    category,
    counts: months.map((m) => cells.get(category)?.get(m) ?? 0),
  }));
  return { months, rows, max: Math.max(0, ...rows.flatMap((r) => r.counts)) };
}

export type GlanceKey = "energy" | "spent" | "screenHours" | "events" | "photos";
export type GlanceRow = { month: string } & Record<GlanceKey, number | null>;

/**
 * One row per month across the shared month range, so every small multiple lines up.
 * Energy is null where the analysis gave no score; counts are 0 in months with no records.
 * `series` lists only the measures that have any data.
 */
export function yearGlance(c: CategoryStats, months: MonthScore[] = []): { data: GlanceRow[]; series: GlanceKey[] } {
  const maps: Record<GlanceKey, Map<string, number>> = {
    energy: new Map(months.map((m) => [m.month, m.energy])),
    spent: new Map(c.finance.byMonth.map((m) => [m.month, m.spent])),
    screenHours: new Map(c.screenTime.byMonth.map((m) => [m.month, Math.round((m.minutes / 60) * 10) / 10])),
    events: new Map(c.calendar.byMonth.map((m) => [m.month, m.events])),
    photos: new Map(c.photos.byMonth.map((m) => [m.month, m.count])),
  };
  const keys = Object.keys(maps) as GlanceKey[];
  const series = keys.filter((k) => maps[k].size > 0);
  const range = monthRange(series.flatMap((k) => [...maps[k].keys()]));
  const data = range.map((month) => {
    const row = { month } as GlanceRow;
    for (const k of keys) row[k] = maps[k].get(month) ?? (k === "energy" ? null : 0);
    return row;
  });
  return { data, series };
}
