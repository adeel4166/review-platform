/** Window event fired by `instrumentation-client.ts` when a client navigation starts; `detail` is the target URL. */
export const NAV_START_EVENT = "rp:nav-start";

/** Window property holding the latest navigation start (`{ url, at }`), for a watchdog that mounts after it fired. */
export const NAV_START_GLOBAL = "__rpNavStart";

/** Path + sorted query, ignoring the hash and Next's `_rsc` cache-buster, so two spellings of one URL compare equal. */
export function navKey(href: string, base: string): string {
  const u = new URL(href, base);
  u.searchParams.delete("_rsc");
  u.searchParams.sort();
  const q = u.searchParams.toString();
  return q ? `${u.pathname}?${q}` : u.pathname;
}

/** Re-checks after a navigation starts: early ones catch the usual stall right after the response, late ones are a backstop. */
export const NUDGE_DELAYS_MS = [80, 200, 400, 800, 1500, 3000, 6000] as const;
