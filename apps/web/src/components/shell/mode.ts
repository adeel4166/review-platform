"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** The two sides of the platform: Social (feed, posts, profiles) and Shop (products, sellers, compare). */
export type Mode = "social" | "shop";

const SHOP = /^\/(shop|find|products|compare|sellers)(\/|$)/;
const SOCIAL = /^\/(p|u|create)(\/|$)/;
const KEY = "rp-mode";

/** Mode a path belongs to; `null` for shared pages (search, saved, notifications, account) that keep the last mode. */
export function modeOf(pathname: string): Mode | null {
  if (pathname === "/") return "social";
  if (SHOP.test(pathname)) return "shop";
  if (SOCIAL.test(pathname)) return "social";
  return null;
}

/** Where each mode starts. */
export const MODE_HOME: Record<Mode, string> = { social: "/", shop: "/shop" };

/**
 * Current mode: taken from the URL on mode pages, remembered on shared ones. Starts as "social" on the server and
 * first paint, then settles after mount, so markup never differs between server and client.
 */
export function useMode(): Mode {
  const pathname = usePathname() || "/";
  const fromPath = modeOf(pathname);
  const [stored, setStored] = useState<Mode>("social");
  useEffect(() => {
    if (fromPath) {
      setStored(fromPath);
      try { window.localStorage.setItem(KEY, fromPath); } catch { /* storage blocked: mode just resets */ }
      return;
    }
    try {
      const v = window.localStorage.getItem(KEY);
      if (v === "shop" || v === "social") setStored(v);
    } catch { /* ignore */ }
  }, [fromPath]);
  return fromPath ?? stored;
}
