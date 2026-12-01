"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ApiError, api } from "@/lib/upload";
import { QueueError, QueueLoading } from "./QueueStates";

interface Overview {
  requests: { id: string; name: string; slug: string; status: string; planRequestedAt: string }[];
  pro: { id: string; name: string; slug: string; planUntil: string | null }[];
  sponsored: { id: string; name: string; slug: string; sponsoredUntil: string; seller: { name: string } | null }[];
  unmatched: { id: string; provider: string; providerEventId: string; type: string; createdAt: string }[];
}

const date = (d: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "—");
const inputCls = "h-9 rounded-md border border-transparent bg-bg px-3 text-sm text-text focus:outline-hidden focus:ring-2 focus:ring-primary";
const btn = "inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold disabled:opacity-60";
const ERR: Record<string, string> = {
  not_sponsorable: "Only live products of verified businesses can be sponsored.",
  not_found: "Not found. Check the id and try again.",
  TWO_FACTOR_REQUIRED: "Verify your second factor first.",
  validation_error: "Check the values and try again.",
};

/** Admin: activate Pro after payment (manual billing), end Pro, and manage sponsored placements. Every change is audited server-side. */
export function BusinessPlansAdmin() {
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [months, setMonths] = useState(1);
  const [productId, setProductId] = useState("");
  const [days, setDays] = useState(7);

  const load = useCallback(async () => {
    setFailed(false);
    try { setData(await api<Overview>("/api/admin/business-plans")); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/admin/business-plans", { method: "POST", body: JSON.stringify(body) });
      setMsg({ ok: true, text: ok });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: ERR[e instanceof ApiError ? e.code ?? "" : ""] ?? "Could not save. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <section className="px-4 py-6 md:px-6"><QueueError>Could not load plans. <button type="button" onClick={load} className="ms-2 font-semibold text-link underline">Retry</button></QueueError></section>;
  if (!data) return <section className="px-4 py-6 md:px-6"><QueueLoading label="Loading plans…" /></section>;
  const card = "rounded-lg bg-surface p-5 shadow-sm";

  return (
    <section aria-labelledby="bp-h" className="space-y-5 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="bp-h" className="text-2xl font-bold tracking-tight text-text">Business plans</h1>
          <p className="mt-1 max-w-reading text-sm text-text-muted">Switch Pro on after you have received payment. Plans and sponsorships never change reviews, ratings or review order.</p>
        </div>
        <button type="button" onClick={load} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-xs font-semibold text-text shadow-sm hover:bg-bg-subtle"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" /> Refresh</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>{msg.text}</p>}

      {data.unmatched.length > 0 && (
        <section className={`${card} border-l-4 border-warning`} aria-labelledby="um-h">
          <h2 id="um-h" className="text-base font-bold">Payments to check ({data.unmatched.length})</h2>
          <p className="mt-1 text-xs text-text-muted">Verified provider events we could not link to a checkout. Look the event up in the provider dashboard, then activate Pro for the right business below.</p>
          <ul className="mt-3 divide-y divide-border text-sm">
            {data.unmatched.map((e) => <li key={e.id} className="py-2"><span className="font-mono text-xs">{e.providerEventId}</span> <span className="text-text-muted">· {e.provider} · {e.type} · {date(e.createdAt)}</span></li>)}
          </ul>
        </section>
      )}

      <section className={card} aria-labelledby="req-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="req-h" className="text-base font-bold">Upgrade requests ({data.requests.length})</h2>
          <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">Months of Pro
            <input type="number" min={1} max={36} value={months} onChange={(e) => setMonths(Math.max(1, Math.min(36, Number(e.target.value) || 1)))} className={`${inputCls} w-20`} />
          </label>
        </div>
        {data.requests.length === 0 ? <p className="mt-3 text-sm text-text-muted">No pending requests.</p> : (
          <ul className="mt-3 divide-y divide-border">
            {data.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span><a href={`/sellers/${r.slug}`} className="font-semibold hover:text-link">{r.name}</a> <span className="text-text-muted">· requested {date(r.planRequestedAt)} · {r.status.toLowerCase()}</span></span>
                <button type="button" disabled={busy} onClick={() => act({ action: "setPlan", sellerId: r.id, plan: "PRO", months }, `${r.name} is now on Pro for ${months} month(s).`)} className={`${btn} bg-primary text-on-primary hover:bg-primary-hover`}>Activate Pro</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="pro-h">
        <h2 id="pro-h" className="text-base font-bold">Pro businesses ({data.pro.length})</h2>
        {data.pro.length === 0 ? <p className="mt-3 text-sm text-text-muted">None yet.</p> : (
          <ul className="mt-3 divide-y divide-border">
            {data.pro.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span><a href={`/sellers/${s.slug}`} className="font-semibold hover:text-link">{s.name}</a> <span className="text-text-muted">· until {date(s.planUntil)}</span></span>
                <span className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => act({ action: "setPlan", sellerId: s.id, plan: "PRO", months }, `${s.name}: Pro renewed for ${months} month(s) from today.`)} className={`${btn} bg-bg-subtle text-text hover:bg-border`}>Renew {months} mo</button>
                  <button type="button" disabled={busy} onClick={() => act({ action: "setPlan", sellerId: s.id, plan: "FREE" }, `${s.name} is back on Free.`)} className={`${btn} bg-bg-subtle text-danger hover:bg-danger-bg`}>End Pro</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="sp-h">
        <h2 id="sp-h" className="text-base font-bold">Sponsored products ({data.sponsored.length})</h2>
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (productId.trim()) void act({ action: "sponsor", productId: productId.trim(), days }, `Sponsored for ${days} day(s).`); }}>
          <label className="text-xs font-semibold text-text-muted">Product id<br /><input value={productId} onChange={(e) => setProductId(e.target.value)} placeholder="e.g. cmx4…" className={`${inputCls} w-64`} /></label>
          <label className="text-xs font-semibold text-text-muted">Days<br /><input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))} className={`${inputCls} w-20`} /></label>
          <button type="submit" disabled={busy || !productId.trim()} className={`${btn} bg-primary text-on-primary hover:bg-primary-hover`}>Sponsor</button>
        </form>
        {data.sponsored.length > 0 && (
          <ul className="mt-3 divide-y divide-border">
            {data.sponsored.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span><a href={`/products/${p.slug}`} className="font-semibold hover:text-link">{p.name}</a> <span className="text-text-muted">· {p.seller?.name ?? "—"} · until {date(p.sponsoredUntil)}</span></span>
                <button type="button" disabled={busy} onClick={() => act({ action: "sponsor", productId: p.id, days: 0 }, `${p.name} is no longer sponsored.`)} className={`${btn} bg-bg-subtle text-danger hover:bg-danger-bg`}>Stop</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
