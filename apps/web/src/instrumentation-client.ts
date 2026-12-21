/**
 * Next.js client hook: runs on every App Router navigation (push, replace, back/forward). It only announces the target
 * URL so `NavCommitWatchdog` can check that the navigation really commits; see that component for why. The event name
 * and global are written out (not imported) so this file stays out of the shared bundle's module graph; they must match
 * NAV_START_EVENT and NAV_START_GLOBAL in components/shell/nav-commit.ts.
 */
export function onRouterTransitionStart(url: string) {
  // Also kept on window: a navigation can start during hydration, before the watchdog's listener is attached.
  (window as unknown as Record<string, unknown>).__rpNavStart = { url, at: performance.now() };
  window.dispatchEvent(new CustomEvent("rp:nav-start", { detail: url }));
}
