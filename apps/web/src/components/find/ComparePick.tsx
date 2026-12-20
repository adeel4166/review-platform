"use client";

import { useEffect, useState } from "react";

/** Products picked for comparing. Kept in the browser tab, so picks survive switching store tabs and new searches. */
export interface Pick { store: "amazon" | "walmart"; id: string; q: string }

const KEY = "rp-find-compare";
export const MAX_PICKS = 4;

function read(): Pick[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Pick[];
    return Array.isArray(v) ? v.slice(0, MAX_PICKS) : [];
  } catch {
    return [];
  }
}

function write(v: Pick[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* private mode: the buttons simply do nothing */
  }
  window.dispatchEvent(new Event(KEY));
}

function usePicks() {
  const [picks, setPicks] = useState<Pick[]>([]);
  useEffect(() => {
    const sync = () => setPicks(read());
    sync();
    window.addEventListener(KEY, sync);
    return () => window.removeEventListener(KEY, sync);
  }, []);
  return picks;
}

export function CompareButton({ pick, labels }: { pick: Pick; labels: { add: string; added: string } }) {
  const picks = usePicks();
  const same = (p: Pick) => p.store === pick.store && p.id === pick.id;
  const on = picks.some(same);
  return (
    <button type="button" aria-pressed={on} disabled={!on && picks.length >= MAX_PICKS}
      onClick={() => write(on ? read().filter((p) => !same(p)) : [...read(), pick])}
      className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold disabled:opacity-50 ${on ? "border-success bg-success-bg text-success" : "border-border text-text"}`}>
      {on ? `✓ ${labels.added}` : `+ ${labels.add}`}
    </button>
  );
}

export function CompareBar({ labels }: { labels: { go: string; clear: string; more: string } }) {
  const picks = usePicks();
  if (!picks.length) return null;
  const qs = new URLSearchParams(picks.map((p): [string, string] => ["p", `${p.store}|${p.id}|${p.q}`])).toString();
  return (
    <div role="region" aria-label={labels.go} className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-md items-center gap-3 rounded-full border border-border bg-surface px-4 py-2 shadow-md md:bottom-4">
      <span className="min-w-0 flex-1 text-sm font-semibold text-text">{picks.length < 2 ? labels.more : `${picks.length}/${MAX_PICKS}`}</span>
      <button type="button" onClick={() => write([])} className="min-h-10 text-sm font-semibold text-text-muted">{labels.clear}</button>
      {picks.length >= 2 && <a href={`/find/compare?${qs}`} rel="nofollow" className="apx-btn apx-btn-pill inline-flex min-h-10 items-center px-5 text-sm">{labels.go} ({picks.length})</a>}
    </div>
  );
}
