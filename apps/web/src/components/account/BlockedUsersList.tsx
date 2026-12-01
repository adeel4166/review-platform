"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";

interface Blocked { id: string; handle: string; displayName: string }

/** The signed-in user's block list with unblock (GET /api/me/blocks, DELETE /api/blocks/:userId). */
export function BlockedUsersList() {
  const [items, setItems] = useState<Blocked[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/me/blocks", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((b: { items: Blocked[] }) => { if (live) setItems(b.items); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  async function unblock(u: Blocked) {
    setBusy(u.id);
    const res = await fetch(`/api/blocks/${encodeURIComponent(u.id)}`, { method: "DELETE", headers: { "Content-Type": "application/json" } }).catch(() => null);
    if (res?.ok) setItems((xs) => xs?.filter((x) => x.id !== u.id) ?? null);
    else setFailed(true);
    setBusy(null);
  }

  if (failed) return <p role="alert" className="mt-4 rounded-md bg-danger-bg p-3 text-sm text-danger">Could not load or update your block list. Please try again.</p>;
  if (!items) return <p className="mt-4 text-sm text-text-muted">Loading…</p>;
  if (items.length === 0) return <p className="mt-4 rounded-md bg-bg p-4 text-sm text-text-muted">You haven&apos;t blocked anyone. You can block someone from their profile.</p>;
  return (
    <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
      {items.map((u) => (
        <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <Link href={`/u/${u.handle}`} className="flex min-w-0 items-center gap-3">
            <Avatar name={u.displayName} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-text">{u.displayName}</span>
              <span className="block truncate text-xs text-text-muted">@{u.handle}</span>
            </span>
          </Link>
          <button type="button" disabled={busy === u.id} onClick={() => unblock(u)} className="inline-flex h-9 items-center rounded-full bg-bg-subtle px-4 text-xs font-semibold text-text hover:bg-border disabled:opacity-60">
            Unblock
          </button>
        </li>
      ))}
    </ul>
  );
}
