"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BULK_MAX, parseBulkList } from "@/server/product-import/bulk";
import { MARKETPLACES, type MarketplaceCode } from "@/server/product-import/amazon";
import { Pill } from "./ui";
import { btnGhost, btnPrimary, field } from "./actions";

interface Draft {
  asin: string;
  purchaseUrl: string;
  name: string;
  brand: string | null;
  categoryName: string;
  priceLabel: string | null;
  description: string;
  images: string[];
  specs: Record<string, string>;
  externalToken: string | null;
  duplicate: { slug: string; name: string } | null;
}
type State = "queued" | "fetching" | "ready" | "failed" | "publishing" | "published" | "publish_failed";
interface Row {
  key: string;
  input: string;
  state: State;
  error?: string;
  draft?: Draft;
  quality?: number;
  selected: boolean;
  name: string;
  category: string;
  slug?: string;
}

const STATE_LABEL: Record<State, string> = {
  queued: "Waiting", fetching: "Fetching…", ready: "Ready", failed: "Could not fetch", publishing: "Publishing…", published: "Published", publish_failed: "Publish failed",
};
const STATE_TONE: Record<State, string> = { queued: "PAUSED", fetching: "PENDING", ready: "ACTIVE", failed: "REJECTED", publishing: "PENDING", published: "VERIFIED", publish_failed: "REJECTED" };

async function post(path: string, body: unknown): Promise<{ ok: boolean; status: number; body: Record<string, unknown> | null }> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}
const errMsg = (b: Record<string, unknown> | null, fallback: string) => {
  const e = b?.error as { code?: string; message?: string } | undefined;
  return e?.message ? e.message : e?.code ? `Failed (${e.code})` : fallback;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Admin bulk import: paste ASINs or Amazon links, check each product's details, edit what is wrong, then publish the good ones
 * under one seller. Works one product per request (two at a time), so a long list never hits a request timeout.
 */
export function BulkImport({ sellers, initialText = "" }: { sellers: { id: string; name: string; status: string }[]; initialText?: string }) {
  const [sellerId, setSellerId] = useState(sellers[0]?.id ?? "");
  const [marketplace, setMarketplace] = useState<MarketplaceCode>("US");
  const [text, setText] = useState(initialText);
  // Products picked on the Trending page arrive already listed: the admin only has to press "Fetch".
  const [rows, setRows] = useState<Row[]>(() => parseBulkList(initialText, "US").entries.map((e) => ({ key: e.key, input: e.input, state: "queued", selected: false, name: "", category: "" })));
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<"fetch" | "publish" | null>(null);
  const stop = useRef(false);

  const patch = (key: string, p: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...p } : r)));

  function prepare() {
    const parsed = parseBulkList(text, marketplace);
    setRows(parsed.entries.map((e) => ({ key: e.key, input: e.input, state: "queued", selected: false, name: "", category: "" })));
    const bits = [`${parsed.entries.length} product(s) found`];
    if (parsed.duplicates) bits.push(`${parsed.duplicates} repeated entry(ies) ignored`);
    if (parsed.invalid.length) bits.push(`not an ASIN or Amazon link: ${parsed.invalid.slice(0, 5).join(", ")}${parsed.invalid.length > 5 ? "…" : ""}`);
    if (parsed.truncated) bits.push(`only the first ${BULK_MAX} are used; run the rest afterwards`);
    setNote(bits.join(" · ") + ".");
  }

  async function onFile(f: File | undefined) {
    if (f) setText(await f.text());
  }

  async function fetchOne(row: Row) {
    patch(row.key, { state: "fetching", error: undefined });
    const r = await post("/api/admin/product-import/bulk", { sellerId, input: row.input, marketplace });
    if (!r.ok) { patch(row.key, { state: "failed", error: errMsg(r.body, "Could not fetch this product.") }); return; }
    const { draft, quality } = r.body as unknown as { draft: Draft; quality: number };
    patch(row.key, { state: "ready", draft, quality, name: draft.name, category: draft.categoryName, selected: !draft.duplicate });
  }

  async function fetchAll() {
    if (!sellerId) return;
    stop.current = false;
    setBusy("fetch");
    const todo = rows.filter((r) => r.state === "queued" || r.state === "failed");
    let i = 0;
    const worker = async () => {
      while (!stop.current) {
        const row = todo[i++];
        if (!row) return;
        await fetchOne(row);
      }
    };
    await Promise.all([worker(), (async () => { await sleep(1500); await worker(); })()]);
    setBusy(null);
  }

  async function publishOne(row: Row) {
    const d = row.draft!;
    patch(row.key, { state: "publishing", error: undefined });
    const fd = new FormData();
    fd.append("name", row.name.trim());
    if (d.brand) fd.append("brandName", d.brand);
    fd.append("categoryName", row.category.trim() || "General");
    fd.append("storePlatform", "Amazon");
    fd.append("purchaseUrl", d.purchaseUrl);
    if (d.priceLabel) fd.append("priceLabel", d.priceLabel);
    if (d.description) fd.append("description", d.description);
    if (d.images.length) fd.append("importedImageUrls", JSON.stringify(d.images));
    if (d.externalToken) fd.append("externalToken", d.externalToken);
    if (Object.keys(d.specs).length) fd.append("specs", JSON.stringify(d.specs));
    const res = await fetch(`/api/sellers/${sellerId}/products`, { method: "POST", body: fd });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok) patch(row.key, { state: "published", slug: String(body?.slug ?? ""), selected: false });
    else patch(row.key, { state: "publish_failed", error: errMsg(body, "Could not publish this product.") });
  }

  async function publishAll() {
    if (!window.confirm(`Publish ${picked.length} product(s) under ${sellers.find((s) => s.id === sellerId)?.name ?? "this seller"}?`)) return;
    stop.current = false;
    setBusy("publish");
    for (const row of picked) {
      if (stop.current) break;
      await publishOne(row);
    }
    setBusy(null);
  }

  const picked = rows.filter((r) => r.selected && (r.state === "ready" || r.state === "publish_failed") && r.draft && r.name.trim().length >= 2);
  const count = (s: State) => rows.filter((r) => r.state === s).length;
  const canFetch = !busy && !!sellerId && rows.some((r) => r.state === "queued" || r.state === "failed");
  const fetched = rows.filter((r) => r.state !== "queued" && r.state !== "fetching").length;
  // Which of the three steps the admin is on now.
  const step = rows.length === 0 ? 1 : picked.length > 0 || count("published") > 0 ? 3 : 2;

  return (
    <div className="space-y-4">
      <ol className="grid gap-2 sm:grid-cols-3">
        {[["Paste your list", "ASINs or Amazon links"], ["Fetch and check", "Photos, price and details"], ["Publish", "Only the ticked products"]].map(([title, hint], i) => (
          <li key={title} aria-current={step === i + 1 ? "step" : undefined} className={`flex items-center gap-3 rounded-lg border bg-surface p-3 ${step === i + 1 ? "border-primary" : "border-border"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${step >= i + 1 ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted"}`}>{i + 1}</span>
            <span><span className="block text-sm font-semibold text-text">{title}</span><span className="block text-xs text-text-muted">{hint}</span></span>
          </li>
        ))}
      </ol>
      <section className="space-y-3 rounded-lg bg-surface p-4 shadow-sm md:p-5">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-sm font-semibold text-text">Publish under seller
            <select value={sellerId} onChange={(e) => setSellerId(e.target.value)} className={`${field} mt-1`}>
              {sellers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.status})</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-text">Marketplace for plain ASINs
            <select value={marketplace} onChange={(e) => setMarketplace(e.target.value as MarketplaceCode)} className={`${field} mt-1`}>
              {(Object.keys(MARKETPLACES) as MarketplaceCode[]).map((c) => <option key={c} value={c}>{MARKETPLACES[c].label} ({MARKETPLACES[c].domain})</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm font-semibold text-text">ASINs or Amazon links (one per line, up to {BULK_MAX})
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} placeholder={"B09XYZ1234\nhttps://www.amazon.com/dp/B0ABCDE123"} className="mt-1 block w-full rounded-md border border-border bg-bg p-3 font-mono text-sm text-text focus:outline-hidden focus:ring-2 focus:ring-primary" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${btnGhost} cursor-pointer`}>Load a .txt / .csv file
            <input type="file" accept=".txt,.csv,text/plain,text/csv" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
          <button type="button" disabled={!!busy || !text.trim()} onClick={prepare} className={btnPrimary}>Check list</button>
          <button type="button" disabled={!canFetch} onClick={fetchAll} className={btnPrimary}>Fetch product details</button>
          {busy && <button type="button" onClick={() => { stop.current = true; }} className={btnGhost}>Stop</button>}
        </div>
        {note && <p role="status" className="text-sm text-text-muted">{note}</p>}
      </section>

      {rows.length > 0 && (
        <section className="space-y-3">
          {/* Stays in view while scrolling a long list. */}
          <div className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3 shadow-sm">
            <p className="text-sm text-text">
              {rows.length} total · <b>{count("ready")}</b> ready · <b>{count("published")}</b> published · <b>{count("failed") + count("publish_failed")}</b> failed
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => setRows((all) => all.map((r) => (r.state === "ready" && r.draft ? { ...r, selected: !r.draft.duplicate } : r)))} className={btnGhost}>Select all ready</button>
              <button type="button" disabled={!!busy} onClick={() => setRows((all) => all.map((r) => ({ ...r, selected: false })))} className={btnGhost}>Clear selection</button>
              <button type="button" disabled={!!busy || picked.length === 0} onClick={publishAll} className={btnPrimary}>Publish {picked.length} selected</button>
            </div>
            {busy === "fetch" && <progress className="h-2 w-full basis-full accent-primary" max={rows.length} value={fetched} aria-label={`${fetched} of ${rows.length} fetched`} />}
          </div>
          <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-border bg-bg-subtle text-xs uppercase tracking-wide text-text-muted">
                <tr>{["", "Product", "Category", "Price", "Quality", "Status"].map((h, i) => <th key={i} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => {
                  const editable = r.state === "ready" || r.state === "publish_failed";
                  return (
                    <tr key={r.key}>
                      <td className="px-3 py-2 align-top">
                        <input type="checkbox" checked={r.selected} disabled={!editable || !!busy} onChange={(e) => patch(r.key, { selected: e.target.checked })} aria-label={`Select ${r.name || r.input}`} />
                      </td>
                      <td className="px-3 py-2 align-top">
                        {editable && r.draft ? (
                          <div className="flex gap-3">
                            {r.draft.images[0] ? <img src={r.draft.images[0]} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-md border border-border bg-white object-contain" /> : <span className="h-14 w-14 shrink-0 rounded-md bg-bg-subtle" />}
                            <div className="min-w-0 flex-1">
                            <input value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} maxLength={120} className={field} aria-label="Product name" />
                            <span className="mt-1 block text-xs text-text-muted">{r.draft.brand ? `${r.draft.brand} · ` : ""}ASIN {r.draft.asin} · {r.draft.images.length} photo(s) · {Object.keys(r.draft.specs).length} spec(s)</span>
                            {r.draft.duplicate && <span className="block text-xs text-warning">Already listed: <Link href={`/products/${r.draft.duplicate.slug}`} className="underline">{r.draft.duplicate.name}</Link> (tick the box to add it again)</span>}
                            </div>
                          </div>
                        ) : (
                          <><span className="font-mono text-xs">{r.input.slice(0, 70)}</span>{r.slug && <Link href={`/products/${r.slug}`} className="block text-xs text-link">{r.name}</Link>}</>
                        )}
                        {r.error && <span role="alert" className="mt-1 block text-xs text-danger">{r.error}</span>}
                      </td>
                      <td className="px-3 py-2 align-top">{editable ? <input value={r.category} onChange={(e) => patch(r.key, { category: e.target.value })} maxLength={60} className={field} aria-label="Category" /> : (r.category || "—")}</td>
                      <td className="px-3 py-2 align-top">{r.draft?.priceLabel ?? "—"}</td>
                      <td className="px-3 py-2 align-top">{r.quality === undefined ? "—" : <Pill tone={r.quality >= 70 ? "ACTIVE" : r.quality >= 50 ? "PENDING" : "REJECTED"}>{`${r.quality}/100`}</Pill>}</td>
                      <td className="px-3 py-2 align-top"><Pill tone={STATE_TONE[r.state]}>{STATE_LABEL[r.state]}</Pill></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-text-muted">The Amazon affiliate tag is added when a shopper clicks Buy (set it in <Link href="/admin/affiliate" className="text-link">Affiliate tags</Link>). Photos are copied from Amazon; ratings and the buyer verdict come from the same fetch. Admin imports go live straight away.</p>
        </section>
      )}
    </div>
  );
}
