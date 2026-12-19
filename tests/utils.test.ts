import { describe, expect, it } from "vitest";
import { LruCache, hashKey } from "@/lib/cache";
import { rateLimited, resetRateLimits } from "@/lib/rateLimit";
import { storyToMarkdown, storyToPlainText } from "@/lib/storyExport";

describe("LruCache", () => {
  it("returns cached values until they expire", () => {
    const cache = new LruCache<number>(10, 1000);
    cache.set("a", 1, 0);
    expect(cache.get("a", 500)).toBe(1);
    expect(cache.get("a", 1500)).toBeUndefined();
  });

  it("evicts the least recently used entry", () => {
    const cache = new LruCache<number>(2, 10_000);
    cache.set("a", 1, 0);
    cache.set("b", 2, 0);
    cache.get("a", 0); // a is now most recent
    cache.set("c", 3, 0);
    expect(cache.get("b", 0)).toBeUndefined();
    expect(cache.get("a", 0)).toBe(1);
    expect(cache.size).toBe(2);
  });

  it("hashes inputs stably", () => {
    expect(hashKey("x", 1)).toBe(hashKey("x", 1));
    expect(hashKey("x", 1)).not.toBe(hashKey("x", 2));
  });
});

describe("rateLimited", () => {
  it("allows calls again once the window has passed", () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) rateLimited("u", 0, 3);
    expect(rateLimited("u", 0, 3)).toBe(true);
    expect(rateLimited("u", 61_000, 3)).toBe(false);
  });
});

describe("story export", () => {
  const story = { title: "My year", paragraphs: ["One.", "Two."], highlights: ["Ran 500 km"] };
  it("formats Markdown", () => {
    expect(storyToMarkdown(story)).toBe("# My year\n\nOne.\n\nTwo.\n\n## Highlights\n- Ran 500 km\n\n_Made with YearWise_");
  });
  it("formats plain text", () => {
    expect(storyToPlainText(story)).toBe("My year\n\nOne.\nTwo.\n\n• Ran 500 km");
  });
});
