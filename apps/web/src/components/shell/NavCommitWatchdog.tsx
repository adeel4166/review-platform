"use client";

import { useEffect, useReducer } from "react";
import { NAV_START_EVENT, NUDGE_DELAYS_MS, navKey } from "./nav-commit";

/**
 * Works around a React bug in the React build that ships inside Next 15.5 (19.2 canary): right after a page loads, a
 * client navigation's data can arrive while React is still hydrating, the "data is ready" ping is dropped, and the
 * navigation never commits. The URL and the page stay as they were, so the first filter click (category chip,
 * Verified switch) seems to do nothing. Fixed upstream in React 19.3 (react/react PR 36134; issues 37830 and 38029),
 * which only ships with Next 16.
 *
 * Any state update makes React retry the suspended navigation, which then commits at once. So while a navigation is
 * pending and the URL has not changed yet, this re-renders a component that draws nothing, a few times, then stops.
 * When the navigation commits normally (almost always), the checks see the new URL and do nothing.
 */
export function NavCommitWatchdog() {
  const [, nudge] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let timers: number[] = [];
    const stop = () => { timers.forEach((t) => window.clearTimeout(t)); timers = []; };
    const onStart = (e: Event) => {
      stop();
      const target = navKey((e as CustomEvent<string>).detail, window.location.href);
      if (target === navKey(window.location.href, window.location.href)) return; // hash-only or same URL
      timers = NUDGE_DELAYS_MS.map((ms) => window.setTimeout(() => {
        if (navKey(window.location.href, window.location.href) === target) stop();
        else nudge();
      }, ms));
    };
    window.addEventListener(NAV_START_EVENT, onStart);
    return () => { stop(); window.removeEventListener(NAV_START_EVENT, onStart); };
  }, []);
  return null;
}
