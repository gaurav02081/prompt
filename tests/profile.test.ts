import { describe, expect, it } from "vitest";
import { clampStep, markTourDone, shouldAutoOpenTour, TOUR_STORAGE_KEY, tourSteps } from "@/components/onboarding/tourSteps";
import { cleanProfile, parseProfileName, PROFILE_MAX_CHARS, PROFILE_TEMPLATE } from "@/lib/profile";

describe("parseProfileName", () => {
  it.each([
    ["name: Gaurav", "Gaurav"],
    ["Name - Gaurav Karmakar", "Gaurav"],
    ["---\nname: gaurav karmakar\nrole: student\n---", "Gaurav"],
    ["- **Name:** Priya Sharma", "Priya"],
    ["# Gaurav Karmakar\nRole: engineer", "Gaurav"],
    ["Some intro\n# Ananya\n", "Ananya"],
    ["Hello! I'm Gaurav and I build things.", "Gaurav"],
    ["I am Gaurav from Raipur", "Gaurav"],
    ["My name is Gaurav Karmakar.", "Gaurav"],
    ["# About me\nI'm Rohan", "Rohan"],
  ])("finds the first name in %j", (md, name) => {
    expect(parseProfileName(md)).toBe(name);
  });

  it.each([
    "",
    "I am tired of meetings",
    "I'm not sure what to write",
    "I am Tired",
    "# About me\nGoals: run more",
    "# Your name\nRole: …",
    "Goals for next year: ship more",
  ])("returns null for %j", (md) => {
    expect(parseProfileName(md)).toBeNull();
  });

  it("does not greet the untouched template", () => {
    expect(parseProfileName(PROFILE_TEMPLATE)).toBeNull();
  });
});

describe("cleanProfile", () => {
  it("trims and clips to the limit", () => {
    expect(cleanProfile("  # Gaurav  \n")).toBe("# Gaurav");
    expect(cleanProfile("x".repeat(PROFILE_MAX_CHARS + 50))).toHaveLength(PROFILE_MAX_CHARS);
    expect(cleanProfile("")).toBe("");
  });
});

describe("tour steps", () => {
  it("has six steps and greets by name when known", () => {
    expect(tourSteps(null)).toHaveLength(6);
    expect(tourSteps("Gaurav")[0].title).toBe("Welcome, Gaurav");
    expect(tourSteps(null)[0].title).toBe("Welcome to YearWise");
  });

  it("clamps the step index", () => {
    expect(clampStep(-1, 6)).toBe(0);
    expect(clampStep(9, 6)).toBe(5);
    expect(clampStep(2, 6)).toBe(2);
    expect(clampStep(Number.NaN, 6)).toBe(0);
  });

  it("auto-opens only when storage works and the tour is not done", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(shouldAutoOpenTour(null)).toBe(false);
    expect(shouldAutoOpenTour(storage)).toBe(true);
    markTourDone(storage);
    expect(store.get(TOUR_STORAGE_KEY)).toBe("1");
    expect(shouldAutoOpenTour(storage)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(shouldAutoOpenTour(broken)).toBe(false);
  });
});
