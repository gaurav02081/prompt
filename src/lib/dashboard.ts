import { CATEGORIES, type Category } from "./categories";
import { appMonthRows, spendType } from "./charts";
import type { Analysis, Confidence, Entry, Insight } from "./types";

export interface DashboardStats {
  records: number;
  privateRecords: number;
  sources: { name: string; count: number }[];
  monthsCovered: number;
  avgEnergy: number | null;
  bestMonth: { month: string; energy: number } | null;
  worstMonth: { month: string; energy: number } | null;
  insights: number;
  confidence: Record<Confidence, number>;
  evidenceCoverage: number;
  activity: { month: string; records: number; energy: number | null }[];
  topThemes: { word: string; count: number }[];
  categories: CategoryStats;
}

type MonthRow<K extends string> = { month: string } & Record<K, number>;

export interface CategoryStats {
  counts: Record<Category, number>;
  finance: {
    spent: number;
    received: number;
    transactions: number;
    byMonth: { month: string; spent: number; received: number }[];
    topMerchants: { label: string; spent: number; count: number }[];
    /** Spend by type (food, travel, ...), largest first. */
    byType: { type: string; spent: number }[];
  };
  screenTime: {
    totalMinutes: number;
    topApps: { label: string; minutes: number }[];
    byMonth: { month: string; minutes: number }[];
    /** The top 5 apps of the whole year, in order; colours follow this order in every month. */
    apps: string[];
    /** Minutes per month for each of `apps` plus "Other". */
    byMonthApp: ({ month: string } & Record<string, number | string>)[];
  };
  calendar: {
    events: number;
    totalMinutes: number;
    byMonth: { month: string; events: number }[];
    byWeekday: { day: string; events: number }[];
  };
  photos: { count: number; byMonth: { month: string; count: number }[] };
  aiChats: { count: number; byMonth: { month: string; count: number }[]; topTopics: { word: string; count: number }[] };
}

const STOP = new Set(
  "the a an and or but to of in on at for with from by is was were be been am are i my me we our you your it this that as so not no yes had have has did do does just very got get after before into over about again back new first week weeks month day days year one two three all more most than then when what which who will would could should can".split(
    " ",
  ),
);

/** Meaningful lowercase words (longer than 3 letters, not a stop word) in a record's text. */
function meaningfulWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w));
}

function topWords(texts: string[], limit: number): { word: string; count: number }[] {
  const words = new Map<string, number>();
  for (const text of texts) for (const w of meaningfulWords(text)) words.set(w, (words.get(w) ?? 0) + 1);
  return [...words]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Adds `values` to the row for the entry's month; undated entries are skipped. */
function bumpMonth<K extends string>(map: Map<string, MonthRow<K>>, date: string | null, values: Record<K, number>) {
  if (!date) return;
  const month = date.slice(0, 7);
  const row = map.get(month) ?? ({ month, ...Object.fromEntries(Object.keys(values).map((k) => [k, 0])) } as MonthRow<K>);
  for (const key of Object.keys(values) as K[]) (row as Record<K, number>)[key] += values[key];
  map.set(month, row);
}

const sortedMonths = <T extends { month: string }>(map: Map<string, T>): T[] =>
  [...map.values()].sort((a, b) => a.month.localeCompare(b.month));

const categoryOf = (e: Entry): Category => e.category ?? "journal";

/**
 * Pure per-category numbers (₹ spent, screen time, events, photos, AI chats) for the dashboard and Wrapped.
 * Uncategorised records count as journal; undated records count in totals but not in `byMonth`.
 * AI-chat topics skip private records, like `topThemes`.
 */
/** Savings, SIPs and self-transfers: money moved, not spent. */
const SAVINGS = /\b(savings?|sip|mutual fund|self[- ]transfer|to self|fixed deposit|\bfd\b|ppf|investment)\b/i;
export function isSavingsTransfer(e: Entry): boolean {
  return SAVINGS.test(e.label ?? "") || SAVINGS.test(e.text);
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Free-text categories carry themes; structured rows (₹, app minutes, photo captions) would only surface column names. */
const THEME_CATEGORIES = new Set<Category>(["journal", "productivity", "calendar", "aiChats"]);

export function computeCategoryStats(entries: Entry[]): CategoryStats {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  const money = new Map<string, MonthRow<"spent" | "received">>();
  const merchants = new Map<string, { spent: number; count: number }>();
  const apps = new Map<string, number>();
  const screen = new Map<string, MonthRow<"minutes">>();
  const events = new Map<string, MonthRow<"events">>();
  const photos = new Map<string, MonthRow<"count">>();
  const chats = new Map<string, MonthRow<"count">>();
  const chatTexts: string[] = [];
  const types = new Map<string, number>();
  const appMonths = new Map<string, Map<string, number>>();
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  let spent = 0;
  let received = 0;
  let transactions = 0;
  let screenMinutes = 0;
  let calendarMinutes = 0;

  for (const e of entries) {
    const category = categoryOf(e);
    counts[category] += 1;
    const minutes = e.minutes ?? 0;
    if (category === "finance") {
      const amount = e.amount ?? 0;
      // Moving money to your own savings or investments is not spending.
      const out = amount < 0 && !isSavingsTransfer(e) ? -amount : 0;
      const into = amount > 0 ? amount : 0;
      if (amount !== 0) transactions += 1;
      spent += out;
      received += into;
      bumpMonth(money, e.date, { spent: out, received: into });
      if (out > 0) {
        const label = e.label?.trim() || "Unknown";
        const m = merchants.get(label) ?? { spent: 0, count: 0 };
        merchants.set(label, { spent: m.spent + out, count: m.count + 1 });
        const type = spendType(e.label, e.text);
        types.set(type, (types.get(type) ?? 0) + out);
      }
    } else if (category === "screenTime") {
      screenMinutes += minutes;
      bumpMonth(screen, e.date, { minutes });
      const app = e.label?.trim();
      if (app) apps.set(app, (apps.get(app) ?? 0) + minutes);
      if (e.date) {
        const row = appMonths.get(e.date.slice(0, 7)) ?? new Map<string, number>();
        row.set(app || "", (row.get(app || "") ?? 0) + minutes);
        appMonths.set(e.date.slice(0, 7), row);
      }
    } else if (category === "calendar") {
      calendarMinutes += minutes;
      bumpMonth(events, e.date, { events: 1 });
      if (e.date && /^\d{4}-\d{2}-\d{2}/.test(e.date)) {
        const day = new Date(`${e.date.slice(0, 10)}T00:00:00Z`).getUTCDay();
        if (!Number.isNaN(day)) weekdays[(day + 6) % 7] += 1; // Monday first
      }
    } else if (category === "photos") {
      bumpMonth(photos, e.date, { count: 1 });
    } else if (category === "aiChats") {
      bumpMonth(chats, e.date, { count: 1 });
      if (!e.private) chatTexts.push(e.text);
    }
  }

  const round = (rows: MonthRow<"spent" | "received">[]) =>
    rows.map((r) => ({ month: r.month, spent: Math.round(r.spent), received: Math.round(r.received) }));

  const rankedApps = [...apps].map(([label, minutes]) => ({ label, minutes: Math.round(minutes) })).sort((a, b) => b.minutes - a.minutes);
  const top5 = rankedApps.slice(0, 5).map((a) => a.label);
  const byMonthApp = appMonthRows(appMonths, top5);

  return {
    counts,
    finance: {
      spent: Math.round(spent),
      received: Math.round(received),
      transactions,
      byMonth: round(sortedMonths(money)),
      topMerchants: [...merchants]
        .map(([label, m]) => ({ label, spent: Math.round(m.spent), count: m.count }))
        .sort((a, b) => b.spent - a.spent)
        .slice(0, 6),
      byType: [...types].map(([type, v]) => ({ type, spent: Math.round(v) })).sort((a, b) => b.spent - a.spent),
    },
    screenTime: {
      totalMinutes: Math.round(screenMinutes),
      topApps: rankedApps.slice(0, 6),
      byMonth: sortedMonths(screen),
      apps: top5,
      byMonthApp,
    },
    calendar: {
      events: counts.calendar,
      totalMinutes: Math.round(calendarMinutes),
      byMonth: sortedMonths(events),
      byWeekday: WEEKDAYS.map((day, i) => ({ day, events: weekdays[i] })),
    },
    photos: { count: counts.photos, byMonth: sortedMonths(photos) },
    aiChats: { count: counts.aiChats, byMonth: sortedMonths(chats), topTopics: topWords(chatTexts, 8) },
  };
}

/** Pure, testable summary numbers for the dashboard. */
export function computeStats(entries: Entry[], analysis: Analysis | null): DashboardStats {
  const sourceMap = new Map<string, number>();
  const monthMap = new Map<string, number>();
  for (const e of entries) {
    sourceMap.set(e.source, (sourceMap.get(e.source) ?? 0) + 1);
    if (e.date) monthMap.set(e.date.slice(0, 7), (monthMap.get(e.date.slice(0, 7)) ?? 0) + 1);
  }
  const months = analysis?.months ?? [];
  const energyByMonth = new Map(months.map((m) => [m.month, m.energy]));
  const allMonths = [...new Set([...monthMap.keys(), ...energyByMonth.keys()])].sort();
  const all: Insight[] = analysis ? [...analysis.patterns, ...analysis.turningPoints, ...analysis.blindSpots] : [];
  const cited = new Set(all.flatMap((i) => i.evidence).concat(months.flatMap((m) => m.evidence)));
  const sorted = [...months].sort((a, b) => b.energy - a.energy);
  return {
    records: entries.length,
    privateRecords: entries.filter((e) => e.private).length,
    sources: [...sourceMap].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    monthsCovered: monthMap.size,
    avgEnergy: months.length ? Math.round((months.reduce((s, m) => s + m.energy, 0) / months.length) * 10) / 10 : null,
    bestMonth: sorted[0] ? { month: sorted[0].month, energy: sorted[0].energy } : null,
    worstMonth: sorted.length ? { month: sorted[sorted.length - 1].month, energy: sorted[sorted.length - 1].energy } : null,
    insights: all.length,
    confidence: {
      strong: all.filter((i) => i.confidence === "strong").length,
      moderate: all.filter((i) => i.confidence === "moderate").length,
      thin: all.filter((i) => i.confidence === "thin").length,
    },
    evidenceCoverage: entries.length ? Math.round((entries.filter((e) => cited.has(e.id)).length / entries.length) * 100) : 0,
    activity: allMonths.map((month) => ({ month, records: monthMap.get(month) ?? 0, energy: energyByMonth.get(month) ?? null })),
    topThemes: topWords(
      entries.filter((e) => !e.private && THEME_CATEGORIES.has(categoryOf(e))).map((e) => e.text),
      12,
    ),
    categories: computeCategoryStats(entries),
  };
}
