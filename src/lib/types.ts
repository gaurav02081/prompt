import type { Category } from "./categories";

export type { Category } from "./categories";

export type Confidence = "strong" | "moderate" | "thin";

export interface Entry {
  id: string;
  source: string;
  date: string | null;
  text: string;
  private: boolean;
  /** Life area this record belongs to; missing means "journal" (older saved data). */
  category?: Category;
  /** Money in ₹: negative = spent, positive = received. Finance records only. */
  amount?: number | null;
  /** Usage or duration in minutes (screen time, calendar events). */
  minutes?: number | null;
  /** Merchant (finance) or app name (screen time), when known. */
  label?: string | null;
}

/** An uploaded or pasted source document; `category` is the upload slot the user chose. */
export interface SourceDoc {
  name: string;
  content: string;
  category?: Category;
}

/** Marker for docs produced by /api/extract: `content` is JSON of this shape, parsed without heuristics. */
export interface ExtractedDoc {
  kind: "yearwise-extract";
  rows: { date: string | null; text: string; category: Category }[];
}

export interface Insight {
  title: string;
  detail: string;
  evidence: string[];
  confidence: Confidence;
  caveat?: string;
  date?: string;
  private?: boolean;
}

export interface MonthScore {
  month: string;
  energy: number;
  note: string;
  evidence: string[];
}

export interface Analysis {
  headline: string;
  summary: string;
  months: MonthScore[];
  patterns: Insight[];
  turningPoints: Insight[];
  blindSpots: Insight[];
  dataGaps: string[];
  /** One evidence-backed takeaway per life category that has data (finance, screen time …). */
  categoryNotes?: CategoryNote[];
}

export interface CategoryNote {
  category: Category;
  headline: string;
  detail: string;
  evidence: string[];
  confidence: Confidence;
}

export type InsightKind = "patterns" | "turningPoints" | "blindSpots";

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export type Verdict = "answer" | "revised" | "kept" | "withdrawn";

export interface ChatReply {
  verdict: Verdict;
  answer: string;
  evidence: string[];
  confidence: Confidence;
  revision: { kind: InsightKind; index: number; insight: Insight } | null;
  withdraw: { kind: InsightKind; index: number } | null;
}

export interface PlanAction {
  action: string;
  why: string;
  evidence: string[];
}

export interface Plan {
  intention: string;
  quarters: { quarter: string; focus: string; actions: PlanAction[] }[];
  stopDoing: string[];
  risks: string[];
}

export interface Story {
  title: string;
  paragraphs: string[];
  highlights: string[];
}

export type Mode = "personal" | "team";

export type Language = "en" | "hi" | "hinglish";
