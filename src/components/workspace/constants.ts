import type { InsightKind } from "@/lib/types";

export type Step = "data" | "insights" | "ask" | "plan" | "story";

export interface StepInfo {
  id: Step;
  label: string;
  icon: string;
  /** Tailwind gradient classes for the Dock icon. */
  tint: string;
}

export const STEPS: readonly StepInfo[] = [
  { id: "data", label: "Your data", icon: "📂", tint: "from-sky-400 to-blue-600" },
  { id: "insights", label: "Insights", icon: "📊", tint: "from-fuchsia-400 to-purple-600" },
  { id: "ask", label: "Ask & challenge", icon: "💬", tint: "from-emerald-400 to-green-600" },
  { id: "plan", label: "Next-year plan", icon: "🗓️", tint: "from-orange-300 to-red-500" },
  { id: "story", label: "Shareable story", icon: "📰", tint: "from-pink-400 to-rose-600" },
];

export const KIND_LABEL: Record<InsightKind, string> = {
  patterns: "Patterns",
  turningPoints: "Turning points",
  blindSpots: "Blind spots",
};

export const INSIGHT_KINDS = Object.keys(KIND_LABEL) as InsightKind[];

export const SUGGESTED_QUESTIONS = [
  "Which months drained me most, and why?",
  "What gave me the most energy this year?",
  "What did I keep starting and dropping?",
  "Where did my money go when I was stressed?",
];

export const STORY_TONES = ["warm and reflective", "professional, for LinkedIn", "playful and upbeat", "short and punchy"];

export const STORAGE_KEY = "yearwise-state-v1";
export const MAX_FILE_BYTES = 500_000;
export const SAVE_DEBOUNCE_MS = 400;

/** Shared Tailwind classes for text inputs, so every field looks and focuses the same. */
export const INPUT_CLASS = "w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-sm";
