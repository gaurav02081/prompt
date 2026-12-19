/**
 * In-memory sliding-window rate limiter. It protects the shared AI quota per user on a warm
 * serverless instance; a multi-region deployment would swap this for a shared store (e.g. Redis).
 */

export const RATE_WINDOW_MS = 60_000;
export const RATE_LIMIT = 20;
const MAX_TRACKED_KEYS = 5_000;

const hits = new Map<string, number[]>();

export function rateLimited(key: string, now = Date.now(), limit = RATE_LIMIT): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > MAX_TRACKED_KEYS) prune(now);
  return recent.length > limit;
}

/** Drops keys with no hits inside the window, so memory stays bounded. */
function prune(now: number): void {
  for (const [key, times] of hits) {
    if (times.every((t) => now - t >= RATE_WINDOW_MS)) hits.delete(key);
  }
}

/** Test helper: clears all counters. */
export function resetRateLimits(): void {
  hits.clear();
}
