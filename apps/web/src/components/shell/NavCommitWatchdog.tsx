"use client";

import { useEffect, useReducer } from "react";
import { NAV_START_EVENT, NAV_START_GLOBAL, NUDGE_DELAYS_MS, navKey } from "./nav-commit";

/**
 * Works around a React bug in the React build that ships inside Next 15.5 (19.2 canary): right after a page loads, a
 * client navigation's data can arrive while React is still hydrating, the "data is ready" ping is dropped, and the
 * navigation never commits. The URL and the page stay as they were, so the first filter click (category chip,
 * Verified switch, search tab) seems to do nothing. Fixed upstream in React 19.3 (react/react PR 36134; issues 37830
 * and 38029), which only ships with Next 16.
 *
 * Any state update makes React retry the suspended navigation, which then commits at once. So while a navigation is
 * pending and the URL has not changed yet, this re-renders a component that draws nothing, a few times, then stops.
 * When the navigation commits normally (almost always), the checks see the new URL and do nothing.
 */
const MAX_WATCH_MS = Math.max(...NUDGE_DELAYS_MS);

export function NavCommitWatchdog() {
  const [, nudge] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let timers: number[] = [];
    const here = () => navKey(window.location.href, window.location.href);
    const stop = () => { timers.forEach((t) => window.clearTimeout(t)); timers = []; };
    const watch = (url: string, startedAt: number) => {
      const target = navKey(url, window.location.href);
      if (target === here()) return; // hash-only or same URL: keep any schedule for an earlier navigation
      stop();
      const elapsed = performance.now() - startedAt;
      timers = NUDGE_DELAYS_MS.map((ms) => window.setTimeout(() => {
        if (here() === target) stop();
        else nudge();
      }, Math.max(0, ms - elapsed)));
    };
    // A navigation started during hydration, before this effect ran, is only on window.
    const early = (window as unknown as Record<string, { url: string; at: number } | undefined>)[NAV_START_GLOBAL];
    if (early && performance.now() - early.at < MAX_WATCH_MS) watch(early.url, early.at);
    const onStart = (e: Event) => watch((e as CustomEvent<string>).detail, performance.now());
    window.addEventListener(NAV_START_EVENT, onStart);
    return () => { stop(); window.removeEventListener(NAV_START_EVENT, onStart); };
  }, []);
  return null;
}
