import { isCategory } from "./categories";
import type { Analysis, CategoryNote, ChatReply, Confidence, Insight, InsightKind, MonthScore, Plan, Story, Verdict } from "./types";

const CONF: Confidence[] = ["strong", "moderate", "thin"];
const KINDS: InsightKind[] = ["patterns", "turningPoints", "blindSpots"];
const VERDICTS: Verdict[] = ["answer", "revised", "kept", "withdrawn"];

const str = (v: unknown, max = 1200): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});

/** Keep only evidence IDs that really exist in the user's data (stops invented citations). */
export function cleanEvidence(v: unknown, known: Set<string>): string[] {
  return [
    ...new Set(
      arr(v)
        .map((x) => str(x, 10).toUpperCase())
        .filter((id) => known.has(id)),
    ),
  ].slice(0, 8);
}

/** Honesty guard: an insight with fewer than 2 real citations can never be "strong"; none means "thin". */
export function normalizeInsight(raw: unknown, known: Set<string>): Insight | null {
  const o = obj(raw);
  const title = str(o.title, 160);
  if (!title) return null;
  const evidence = cleanEvidence(o.evidence, known);
  let confidence: Confidence = CONF.includes(o.confidence as Confidence) ? (o.confidence as Confidence) : "moderate";
  if (evidence.length === 0) confidence = "thin";
  else if (evidence.length === 1 && confidence === "strong") confidence = "moderate";
  let caveat = str(o.caveat, 300) || undefined;
  if (evidence.length === 0) caveat = caveat ?? "No direct evidence in your data supports this — treat it as a guess.";
  const date = str(o.date, 10) || undefined;
  return {
    title,
    detail: str(o.detail),
    evidence,
    confidence,
    ...(caveat ? { caveat } : {}),
    ...(date ? { date } : {}),
    ...(o.private === true ? { private: true } : {}),
  };
}

function insights(v: unknown, known: Set<string>): Insight[] {
  return arr(v)
    .map((x) => normalizeInsight(x, known))
    .filter((x): x is Insight => x !== null)
    .slice(0, 8);
}

/** Same honesty guard as insights; known categories only, and at most one note per category. */
export function normalizeCategoryNotes(v: unknown, known: Set<string>): CategoryNote[] {
  const seen = new Set<string>();
  const notes: CategoryNote[] = [];
  for (const raw of arr(v)) {
    const o = obj(raw);
    const headline = str(o.headline, 160);
    if (!isCategory(o.category) || seen.has(o.category) || !headline) continue;
    seen.add(o.category);
    const evidence = cleanEvidence(o.evidence, known);
    let confidence: Confidence = CONF.includes(o.confidence as Confidence) ? (o.confidence as Confidence) : "moderate";
    if (evidence.length === 0) confidence = "thin";
    else if (evidence.length === 1 && confidence === "strong") confidence = "moderate";
    notes.push({ category: o.category, headline, detail: str(o.detail, 600), evidence, confidence });
  }
  return notes;
}

export function normalizeAnalysis(raw: unknown, known: Set<string>): Analysis {
  const o = obj(raw);
  const months: MonthScore[] = arr(o.months)
    .map((m) => {
      const mo = obj(m);
      const month = str(mo.month, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) return null;
      const energy = Math.max(-5, Math.min(5, Math.round(Number(mo.energy) || 0)));
      return { month, energy, note: str(mo.note, 240), evidence: cleanEvidence(mo.evidence, known) };
    })
    .filter((m): m is MonthScore => m !== null)
    .sort((a, b) => a.month.localeCompare(b.month));
  return {
    headline: str(o.headline, 200) || "Your year in review",
    summary: str(o.summary, 1500),
    months,
    patterns: insights(o.patterns, known),
    turningPoints: insights(o.turningPoints, known),
    blindSpots: insights(o.blindSpots, known),
    dataGaps: arr(o.dataGaps)
      .map((x) => str(x, 240))
      .filter(Boolean)
      .slice(0, 6),
    categoryNotes: normalizeCategoryNotes(o.categoryNotes, known),
  };
}

export function normalizeChat(raw: unknown, known: Set<string>): ChatReply {
  const o = obj(raw);
  const evidence = cleanEvidence(o.evidence, known);
  let confidence: Confidence = CONF.includes(o.confidence as Confidence) ? (o.confidence as Confidence) : "moderate";
  if (evidence.length === 0) confidence = "thin";
  const rev = obj(o.revision);
  const kind = rev.kind as InsightKind;
  const index = Number(rev.index);
  const target = KINDS.includes(kind) && Number.isInteger(index) && index >= 0 ? { kind, index } : null;
  const insight = normalizeInsight(rev.insight, known);
  let verdict: Verdict = VERDICTS.includes(o.verdict as Verdict) ? (o.verdict as Verdict) : "answer";
  // A verdict is only kept when it carries what it needs; otherwise it degrades to a plain answer.
  if (verdict === "revised" && !(target && insight)) verdict = "answer";
  if ((verdict === "withdrawn" || verdict === "kept") && !target) verdict = "answer";
  return {
    verdict,
    answer: str(o.answer, 3000) || "I couldn't form an answer from your data.",
    evidence,
    confidence,
    revision: verdict === "revised" && target && insight ? { ...target, insight } : null,
    withdraw: verdict === "withdrawn" && target ? target : null,
  };
}

export function normalizePlan(raw: unknown, known: Set<string>): Plan {
  const o = obj(raw);
  return {
    intention: str(o.intention, 300),
    quarters: arr(o.quarters)
      .slice(0, 4)
      .map((q) => {
        const qo = obj(q);
        return {
          quarter: str(qo.quarter, 20),
          focus: str(qo.focus, 200),
          actions: arr(qo.actions)
            .slice(0, 4)
            .map((a) => {
              const ao = obj(a);
              return { action: str(ao.action, 240), why: str(ao.why, 300), evidence: cleanEvidence(ao.evidence, known) };
            })
            .filter((a) => a.action),
        };
      }),
    stopDoing: arr(o.stopDoing)
      .map((x) => str(x, 200))
      .filter(Boolean)
      .slice(0, 5),
    risks: arr(o.risks)
      .map((x) => str(x, 200))
      .filter(Boolean)
      .slice(0, 5),
  };
}

/** Strip any evidence IDs from story text — the public story must not reference raw records. */
export function normalizeStory(raw: unknown): Story {
  const o = obj(raw);
  const scrub = (s: string) =>
    s
      .replace(/[([]\s*E\d+(?:\s*,\s*E\d+)*\s*[)\]]/g, "")
      .replace(/\bE\d+\b/g, "")
      .replace(/\s+([.,;:!?])/g, "$1")
      .replace(/\s{2,}/g, " ")
      .trim();
  return {
    title: scrub(str(o.title, 160)) || "My year in review",
    paragraphs: arr(o.paragraphs)
      .map((p) => scrub(str(p, 1500)))
      .filter(Boolean)
      .slice(0, 8),
    highlights: arr(o.highlights)
      .map((h) => scrub(str(h, 200)))
      .filter(Boolean)
      .slice(0, 6),
  };
}
