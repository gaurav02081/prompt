import type { Analysis, Entry, Insight } from "./types";

export function publicEntries(entries: Entry[]): Entry[] {
  return entries.filter((e) => !e.private);
}

/** An insight is shareable only if the user did not hide it and none of its evidence is private. */
export function isInsightShareable(insight: Insight, privateIds: Set<string>): boolean {
  return !insight.private && !insight.evidence.some((id) => privateIds.has(id));
}

/** Removes every private entry and every insight/month that leans on private evidence. */
export function redactAnalysis(analysis: Analysis, entries: Entry[]): Analysis {
  const privateIds = new Set(entries.filter((e) => e.private).map((e) => e.id));
  const keep = (list: Insight[]) => list.filter((i) => isInsightShareable(i, privateIds));
  return {
    ...analysis,
    months: analysis.months
      .map((m) => ({ ...m, evidence: m.evidence.filter((id) => !privateIds.has(id)) }))
      .filter((m) => m.evidence.length > 0),
    patterns: keep(analysis.patterns),
    turningPoints: keep(analysis.turningPoints),
    blindSpots: keep(analysis.blindSpots),
  };
}
