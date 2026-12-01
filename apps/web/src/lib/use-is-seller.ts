"use client";

import { useEffect, useState } from "react";
import { useSessionUser } from "./use-session-user";

let cached: Promise<boolean> | null = null;

/** Whether the signed-in user belongs to a business (navigation chrome only). `null` while unknown or signed out. */
export function useIsSeller(): boolean | null {
  const session = useSessionUser();
  const [isSeller, setIsSeller] = useState<boolean | null>(null);
  useEffect(() => {
    if (session.kind !== "in") return;
    let live = true;
    cached ??= fetch("/api/me/business", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { isSeller: false }))
      .then((b: { isSeller?: boolean }) => b.isSeller === true)
      .catch(() => { cached = null; return false; });
    void cached.then((v) => { if (live) setIsSeller(v); });
    return () => { live = false; };
  }, [session.kind]);
  return session.kind === "in" ? isSeller : null;
}
