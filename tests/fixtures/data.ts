import type { Analysis, ChatReply, Entry, Insight } from "@/lib/types";

/** Shared test data, so every suite describes the same small, realistic year. */
export const entries: Entry[] = [
  { id: "E1", source: "journal.md", date: "2026-01-05", text: "Shipped onboarding with Priya, running daily", private: false },
  { id: "E2", source: "journal.md", date: "2026-02-10", text: "Therapy session about anxiety", private: true },
  { id: "E3", source: "spend.csv", date: "2026-02-12", text: "category: running shoes", private: false },
];

export const insight = (title: string, evidence: string[] = ["E1"]): Insight => ({
  title,
  detail: `${title} detail`,
  evidence,
  confidence: "moderate",
});

export const analysis: Analysis = {
  headline: "A year of running",
  summary: "",
  dataGaps: [],
  months: [
    { month: "2026-01", energy: 4, note: "Great start with Priya", evidence: ["E1"] },
    { month: "2026-02", energy: -3, note: "Therapy month", evidence: ["E2"] },
  ],
  patterns: [{ title: "Running lifts mood", detail: "Seen twice", evidence: ["E1", "E3"], confidence: "moderate" }],
  turningPoints: [{ title: "Started therapy", detail: "", evidence: ["E2"], confidence: "thin", date: "2026-02-10" }],
  blindSpots: [],
};

export const reply = (overrides: Partial<ChatReply> = {}): ChatReply => ({
  verdict: "answer",
  answer: "ok",
  evidence: [],
  confidence: "thin",
  revision: null,
  withdraw: null,
  ...overrides,
});
