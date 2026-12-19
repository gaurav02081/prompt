import { computeStats } from "./dashboard";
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
