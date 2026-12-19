/** Content and pure navigation logic for the first-run tour. */

export const TOUR_STORAGE_KEY = "yearwise-tour-done-v1";

export interface TourStep {
  icon: string;
  title: string;
  body: string;
}

/** The six tour steps; the welcome step greets the user by first name when we know it. */
export function tourSteps(name: string | null): TourStep[] {
  return [
    {
      icon: "🪞",
      title: name ? `Welcome, ${name}` : "Welcome to YearWise",
      body: "YearWise turns your real data into an honest review of your year, with every insight tied to evidence.",
    },
    {
      icon: "🙋",
      title: "Tell us about you",
      body: "Add a short me.md (name, role, goals) so the AI speaks to you. Only your first name is ever shown.",
    },
    {
      icon: "📂",
      title: "Bring your data",
      body: "Drop a PhonePe PDF or screenshot, screen-time screenshots, a calendar .ics, Google Photos or a ChatGPT export into its slot. Or press “Load a sample year”.",
    },
    {
      icon: "📊",
      title: "Analyse",
      body: "Get patterns, turning points and blind spots, each with cited records, and a plain warning when the evidence is thin.",
    },
    {
      icon: "💬",
      title: "Explore and ask",
      body: "Browse the dashboard, ask across categories by voice or text, and challenge any insight you disagree with.",
    },
    {
      icon: "🗓️",
      title: "Plan and share",
      body: "Build a next-year plan, a story and your Wrapped. Private items stay out; AI chats and photos are private by default.",
    },
  ];
}

/** Keeps a step index inside [0, count - 1]. */
export function clampStep(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(0, Math.trunc(index) || 0), count - 1);
}

/** True when the tour should open by itself: storage works and the user has not finished it. */
export function shouldAutoOpenTour(storage: Pick<Storage, "getItem"> | null | undefined): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(TOUR_STORAGE_KEY) !== "1";
  } catch {
    return false;
  }
}

/** Remembers that the tour was finished or skipped. */
export function markTourDone(storage: Pick<Storage, "setItem"> | null | undefined): void {
  try {
    storage?.setItem(TOUR_STORAGE_KEY, "1");
  } catch {
    // Storage unavailable: the tour may show again next visit, which is harmless.
  }
}
