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
}

const STOP = new Set(
  "the a an and or but to of in on at for with from by is was were be been am are i my me we our you your it this that as so not no yes had have has did do does just very got get after before into over about again back new first week weeks month day days year one two three all more most than then when what which who will would could should can".split(
    " ",
  ),
);

/** Pure, testable summary numbers for the dashboard. */
export function computeStats(entries: Entry[], analysis: Analysis | null): DashboardStats {
  const sourceMap = new Map<string, number>();
  const monthMap = new Map<string, number>();
  const words = new Map<string, number>();
  for (const e of entries) {
    sourceMap.set(e.source, (sourceMap.get(e.source) ?? 0) + 1);
    if (e.date) monthMap.set(e.date.slice(0, 7), (monthMap.get(e.date.slice(0, 7)) ?? 0) + 1);
    if (e.private) continue;
    for (const w of e.text
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)) {
      if (w.length > 3 && !STOP.has(w)) words.set(w, (words.get(w) ?? 0) + 1);
    }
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
    topThemes: [...words]
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
  };
}
