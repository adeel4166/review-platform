/**
 * Next.js client hook: runs on every App Router navigation (push, replace, back/forward). It only announces the target
 * URL so `NavCommitWatchdog` can check that the navigation really commits; see that component for why. The event name
 * is written out (not imported) so this file stays out of the shared bundle's module graph; it must match NAV_START_EVENT.
 */
export function onRouterTransitionStart(url: string) {
  window.dispatchEvent(new CustomEvent("rp:nav-start", { detail: url }));
}
