"use client";

import { useEffect, useState } from "react";

export interface SessionUser {
  id: string;
  name: string;
  handle: string | null;
  image: string | null;
  role: string;
}

export type SessionState = { kind: "loading" } | { kind: "out" } | { kind: "in"; user: SessionUser };

/**
 * One /api/auth/session request shared by every chrome component (sidebar, top bar, bottom nav) mounted in the same page load.
 * Sign-in and sign-out both do a full page load, which resets this module, so no time-based expiry is needed.
 */
let cached: Promise<SessionState> | null = null;

function load(): Promise<SessionState> {
  if (cached) return cached;
  cached = fetch("/api/auth/session", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : {}))
    .then((b: { user?: { id?: string; name?: string | null; email?: string | null; handle?: string | null; image?: string | null; role?: string } }): SessionState =>
      b?.user?.id
        ? { kind: "in", user: { id: b.user.id, name: b.user.name ?? b.user.email ?? "Me", handle: b.user.handle ?? null, image: b.user.image ?? null, role: b.user.role ?? "user" } }
        : { kind: "out" },
    )
    .catch((): SessionState => {
      cached = null; // allow a retry on the next mount after a network failure
      return { kind: "out" };
    });
  return cached;
}

/** Client-side session snapshot for navigation chrome only. Every page and API still authorises on the server. */
export function useSessionUser(): SessionState {
  const [s, setS] = useState<SessionState>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    void load().then((v) => { if (live) setS(v); });
    return () => { live = false; };
  }, []);
  return s;
}
