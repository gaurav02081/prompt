export type Confidence = "strong" | "moderate" | "thin";

export interface Entry {
  id: string;
  source: string;
  date: string | null;
  text: string;
  private: boolean;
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
