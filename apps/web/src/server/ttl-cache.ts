import { systemClock } from "@rp/core";

/**
 * Tiny per-process cache for public, non-personal data that many visitors load (home sidebar: topic counts, trending).
 * Saves a few DB round trips on every home page view. Concurrent callers share one in-flight load.
 * Errors are not cached. Off in tests, so each test sees its own data.
 */
const store = new Map<string, { at: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  if (process.env.NODE_ENV === "test") return load();
  const now = systemClock.now().getTime();
  const hit = store.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { at: now, value });
  value.catch(() => { if (store.get(key)?.value === value) store.delete(key); });
  return value;
}
