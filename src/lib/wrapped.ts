import { computeStats, type CategoryStats } from "./dashboard";
import { redactAnalysis, redactText } from "./privacy";
import type { Analysis, Entry, MonthScore, Plan, Story } from "./types";

export interface Slide {
  /** Tailwind gradient classes for the slide background. */
  bg: string;
  kicker: string;
  big: string;
  sub?: string;
  list?: string[];
}

const fmtMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString([], { month: "long" });

const extreme = (months: MonthScore[], better: (a: MonthScore, b: MonthScore) => boolean) =>
  months.reduce<MonthScore | null>((best, m) => (!best || better(m, best) ? m : best), null);

/** Label the dashboard gives finance records without a merchant; not worth a Wrapped mention. */
const UNKNOWN_MERCHANT = "Unknown";
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const hours = (minutes: number) => `${Math.round(minutes / 60).toLocaleString("en-IN")} hours`;

/** The month with the highest `value`, or null when every month is zero. */
function busiest<T extends { month: string }>(months: T[], value: (m: T) => number): T | null {
  const top = months.reduce<T | null>((best, m) => (!best || value(m) > value(best) ? m : best), null);
  return top && value(top) > 0 ? top : null;
}

/** One slide per life category with public data: money, screen time, memories and calendar. */
export function categorySlides(cats: CategoryStats, r: (t: string) => string): Slide[] {
  const slides: Slide[] = [];
  const { finance, screenTime, photos, calendar } = cats;
  if (finance.spent > 0)
    slides.push({
      bg: "from-[#11998e] via-[#0b6e4f] to-[#06291f]",
      kicker: "This year you spent",
      big: rupees(finance.spent),
      sub: `across ${finance.transactions} transactions${finance.received > 0 ? ` · ${rupees(finance.received)} came in` : ""}`,
      list: finance.topMerchants
        .filter((m) => m.label !== UNKNOWN_MERCHANT)
        .slice(0, 3)
        .map((m, i) => `${i + 1}. ${r(m.label)} · ${rupees(m.spent)}`),
    });
  const app = screenTime.topApps[0];
  if (app && app.minutes > 0)
    slides.push({
      bg: "from-[#fc466b] via-[#7b2ff7] to-[#1b0b3d]",
      kicker: "Your most-used app",
      big: r(app.label),
      sub: `${hours(app.minutes)} of ${hours(screenTime.totalMinutes)} on screens`,
      list: screenTime.topApps.slice(1, 4).map((a, i) => `${i + 2}. ${r(a.label)}`),
    });
  const photoMonth = busiest(photos.byMonth, (m) => m.count);
  if (photos.count > 0)
    slides.push({
      bg: "from-[#f857a6] via-[#ff5858] to-[#4a0f1c]",
      kicker: "Memories captured",
      big: `${photos.count} moments`,
      sub: photoMonth ? `Most of them in ${fmtMonth(photoMonth.month)}` : undefined,
    });
  const calMonth = busiest(calendar.byMonth, (m) => m.events);
  if (calendar.events > 0 && calMonth)
    slides.push({
      bg: "from-[#36d1dc] via-[#3a6fd8] to-[#0d1b4a]",
      kicker: "Your busiest calendar month",
      big: fmtMonth(calMonth.month),
      sub: `${calMonth.events} of ${calendar.events} events`,
    });
  return slides;
}

/** Builds Wrapped slides from PUBLIC data only: private records, hidden insights and private words are excluded. */
export function buildSlides(entries: Entry[], analysis: Analysis, story: Story | null, plan: Plan | null, privateWords: string[]): Slide[] {
  const publicOnly = entries.filter((e) => !e.private);
  const safe = redactAnalysis(analysis, entries);
  const stats = computeStats(publicOnly, safe);
  const r = (t: string) => redactText(t, privateWords);
  const year = (publicOnly.find((e) => e.date)?.date ?? String(new Date().getFullYear())).slice(0, 4);
  const best = extreme(safe.months, (a, b) => a.energy > b.energy);
  const worst = extreme(safe.months, (a, b) => a.energy < b.energy);
  const slides: Slide[] = [
    {
      bg: "from-[#1db954] via-[#0f8a3e] to-[#0b3d1f]",
      kicker: "YearWise presents",
      big: `Your ${year}, Wrapped`,
      sub: r(story?.title ?? safe.headline),
    },
    {
      bg: "from-[#ff4b2b] via-[#ff416c] to-[#5b0c2d]",
      kicker: "You documented",
      big: `${stats.records} moments`,
      sub: `across ${stats.sources.length} sources and ${stats.monthsCovered} months`,
    },
  ];
  if (best)
    slides.push({
      bg: "from-[#f7b733] via-[#fc4a1a] to-[#4a1004]",
      kicker: "Your most energising month",
      big: fmtMonth(best.month),
      sub: r(best.note),
    });
  if (worst && worst !== best)
    slides.push({
      bg: "from-[#4776e6] via-[#5b3fd1] to-[#1a0b3d]",
      kicker: "Your toughest month",
      big: fmtMonth(worst.month),
      sub: r(worst.note),
    });
  if (stats.topThemes.length)
    slides.push({
      bg: "from-[#c471f5] via-[#8e2de2] to-[#2a0845]",
      kicker: "Your top themes",
      big: "On repeat",
      list: stats.topThemes.slice(0, 5).map((t, i) => `${i + 1}. ${r(t.word)}`),
    });
  slides.push(...categorySlides(stats.categories, r));
  const turning = safe.turningPoints[0];
  if (turning)
    slides.push({ bg: "from-[#00c9ff] via-[#0083b0] to-[#002f4b]", kicker: "The turning point", big: r(turning.title), sub: turning.date });
  if (safe.patterns[0])
    slides.push({
      bg: "from-[#ff9a9e] via-[#e0457b] to-[#3d0a24]",
      kicker: "Your pattern of the year",
      big: r(safe.patterns[0].title),
      sub: r(safe.patterns[0].detail),
    });
  slides.push({
    bg: "from-[#1db954] via-[#191414] to-black",
    kicker: plan ? "Next year, you're going to" : "That's a wrap",
    big: r(plan?.intention || story?.highlights[0] || "Here's to the next one."),
    sub: "Made honestly with YearWise · every insight backed by evidence",
  });
  return slides;
}
