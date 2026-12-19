import { createHash } from "node:crypto";

/**
 * Small LRU cache with a TTL. Used to memoize identical AI requests on a warm instance, so a
 * repeated click (or a re-demo with the same data) costs no tokens and returns instantly.
 */
export class LruCache<V> {
  private readonly store = new Map<string, { value: V; expires: number }>();

  constructor(
    private readonly maxEntries = 100,
    private readonly ttlMs = 10 * 60_000,
  ) {}

  get(key: string, now = Date.now()): V | undefined {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    this.store.delete(key);
    if (hit.expires <= now) return undefined;
    this.store.set(key, hit); // re-insert: Map order doubles as recency order
    return hit.value;
  }

  set(key: string, value: V, now = Date.now()): void {
    this.store.delete(key);
    this.store.set(key, { value, expires: now + this.ttlMs });
    if (this.store.size > this.maxEntries) this.store.delete(this.store.keys().next().value as string);
  }

  get size(): number {
    return this.store.size;
  }
}

/** Stable SHA-256 key for any JSON-serializable input. */
export const hashKey = (...parts: unknown[]): string => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
