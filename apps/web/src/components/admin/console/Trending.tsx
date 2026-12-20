"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { btnGhost, btnPrimary, field } from "./actions";

interface Category { key: string; label: string; custom: boolean }
interface Item { asin: string; title: string; price: string | null; rating: number | null; imageUrl: string | null; rank: number; previousRank: number | null; isNew: boolean; addedSlug: string | null }
type List = "BEST" | "MOVERS";
type Filter = "all" | "new" | "up" | "notAdded";

const FILTERS: [Filter, string][] = [["all", "All"], ["notAdded", "Not added yet"], ["new", "New"], ["up", "Rank went up"]];
const chip = (on: boolean) => `rounded-full px-3.5 py-1.5 text-sm font-semibold ${on ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted"}`;

async function send(path: string, method: string, body?: unknown) {
  const res = await fetch(path, body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) throw new Error((data?.error as { message?: string } | undefined)?.message ?? `Failed (HTTP ${res.status})`);
  return data!;
}

export function Trending({ initial }: { initial: Category[] }) {
  const router = useRouter();
  const [categories, setCategories] = useState(initial);
  const [category, setCategory] = useState(initial[0]?.key ?? "");
  const [list, setList] = useState<List>("BEST");
  const [items, setItems] = useState<Item[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const view = useRef(""); // what is on screen now: a slow answer for another category is ignored

  const load = useCallback(async () => {
    const key = `${category}|${list}`;
    const data = await send(`/api/admin/trending?${new URLSearchParams({ category, list })}`, "GET");
    if (view.current !== key) return null;
    const d = data as unknown as { items: Item[]; updatedAt: string | null; categories: Category[] };
    setItems(d.items);
    setUpdatedAt(d.updatedAt);
    setCategories(d.categories);
    return d;
  }, [category, list]);

  useEffect(() => {
    view.current = `${category}|${list}`;
    setItems([]);
    setUpdatedAt(null);
    setPicked(new Set());
    setError("");
    setStatus("Loading…");
    load().then((d) => d && setStatus("")).catch((e: Error) => { setStatus(""); setError(e.message); });
  }, [category, list, load]);

  async function refresh() {
    const key = `${category}|${list}`;
    setBusy(true);
    setError("");
    try {
      let added = 0, updated = 0;
      for (const page of [1, 2] as const) {
        setStatus(`Reading Amazon page ${page} of 2… this can take up to a minute.`);
        try {
          const r = (await send("/api/admin/trending", "POST", { categoryKey: category, list, page })) as unknown as { added: number; updated: number };
          added += r.added;
          updated += r.updated;
        } catch (e) {
          if (page === 1) throw e;
          setError(`Page 2 failed: ${(e as Error).message}`); // page 1 is saved and shown
        }
      }
      await load();
      if (view.current === key) setStatus(`${added} new, ${updated} updated.`);
    } catch (e) {
      if (view.current === key) { setStatus(""); setError((e as Error).message); }
    } finally {
      setBusy(false);
    }
  }

  async function addCategory() {
    setError("");
    try {
      const c = (await send("/api/admin/trending/categories", "POST", { url })) as unknown as { key: string; label: string };
      setUrl("");
      setCategories((all) => (all.some((a) => a.key === c.key) ? all : [...all, { ...c, custom: true }]));
      setCategory(c.key);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function removeCategory(key: string) {
    if (!window.confirm("Remove this category from the list?")) return;
    try {
      await send("/api/admin/trending/categories", "DELETE", { key });
      setCategories((all) => all.filter((c) => c.key !== key));
      setCategory(categories[0]!.key);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const q = search.trim().toLowerCase();
  const shown = items.filter((i) =>
    (!q || i.title.toLowerCase().includes(q)) &&
    (filter === "all" || (filter === "new" && i.isNew) || (filter === "up" && !!i.previousRank && i.previousRank > i.rank) || (filter === "notAdded" && !i.addedSlug)));
  const selectable = shown.filter((i) => !i.addedSlug);
  const current = categories.find((c) => c.key === category);
  const toggle = (asin: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(asin)) n.add(asin); return n; });

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-lg bg-surface p-4 shadow-sm md:p-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {categories.map((c) => <button key={c.key} type="button" disabled={busy} aria-pressed={category === c.key} onClick={() => setCategory(c.key)} className={chip(category === c.key)}>{c.label}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="List">
          {([["BEST", "Best Sellers"], ["MOVERS", "Movers & Shakers"]] as const).map(([v, label]) => (
            <button key={v} type="button" disabled={busy} aria-pressed={list === v} onClick={() => setList(v)} className={chip(list === v)}>{label}</button>
          ))}
          <button type="button" disabled={busy || !category} onClick={refresh} className={btnPrimary}>{busy ? "Refreshing…" : "Refresh from Amazon"}</button>
          <span className="text-sm text-text-muted">{updatedAt ? `Last update: ${new Date(updatedAt).toLocaleString()}` : "Not fetched yet"}</span>
          {current?.custom && <button type="button" disabled={busy} onClick={() => removeCategory(current.key)} className={btnGhost}>Remove category</button>}
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-link">Add another category</summary>
          <div className="mt-2 flex max-w-2xl flex-wrap gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste an amazon.com Best Sellers page link" aria-label="Amazon Best Sellers link" className={`${field} min-w-0 flex-1`} />
            <button type="button" disabled={busy || !url.trim()} onClick={addCategory} className={btnGhost}>Add</button>
          </div>
        </details>
        {status && <p role="status" className="text-sm text-text-muted">{status}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      </section>

      {items.length === 0 ? (
        !status && <p className="rounded-lg bg-surface p-4 text-sm text-text-muted shadow-sm">No products yet for this list. Press “Refresh from Amazon”.</p>
      ) : (
        <>
          <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 rounded-lg bg-surface p-3 shadow-sm">
            {FILTERS.map(([v, label]) => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className={chip(filter === v)}>{label}</button>)}
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search these products" aria-label="Search these products" className={`${field} w-56`} />
            <span className="ml-auto flex flex-wrap gap-2">
              <button type="button" disabled={!selectable.length} onClick={() => setPicked(new Set(selectable.map((i) => i.asin)))} className={btnGhost}>Select all</button>
              <button type="button" disabled={!picked.size} onClick={() => setPicked(new Set())} className={btnGhost}>Clear</button>
              <button type="button" disabled={!picked.size} onClick={() => router.push(`/admin/bulk-import?asins=${[...picked].join(",")}`)} className={btnPrimary}>Import {picked.size} selected</button>
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {shown.map((i) => (
              <li key={i.asin} className={`flex flex-col rounded-lg bg-surface p-3 shadow-sm ${picked.has(i.asin) ? "ring-2 ring-primary" : ""}`}>
                <label className="block cursor-pointer">
                  <span className="flex items-center justify-between text-sm font-bold text-text">
                    <span>#{i.rank}{i.previousRank && i.previousRank > i.rank ? <span className="ml-1 text-success">▲ {i.previousRank - i.rank}</span> : null}</span>
                    {i.addedSlug ? <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-xs text-text-muted">Added</span>
                      : <input type="checkbox" checked={picked.has(i.asin)} onChange={() => toggle(i.asin)} className="h-5 w-5" />}
                  </span>
                  {i.imageUrl
                    // Plain img: a remote Amazon thumbnail on an admin screen.
                    ? <img src={i.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="mx-auto my-2 h-36 w-full object-contain" />
                    : <span className="my-2 block h-36 rounded-md bg-bg-subtle" />}
                  <span className="line-clamp-3 text-sm text-text">{i.title}</span>
                  <span className="mt-1 block text-sm text-text-muted">{[i.price, i.rating ? `★ ${i.rating}` : null, i.isNew ? "New" : null].filter(Boolean).join(" · ")}</span>
                </label>
                {i.addedSlug && <Link href={`/products/${i.addedSlug}`} className="mt-1 text-xs text-link">Open product</Link>}
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="text-sm text-text-muted">Nothing matches this filter.</p>}
        </>
      )}
    </div>
  );
}
