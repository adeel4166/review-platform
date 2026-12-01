"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, PackageCheck, RefreshCw, X } from "lucide-react";
import { ApiError, api } from "@/lib/upload";
import { QueueError, QueueLoading } from "./QueueStates";

interface PendingProduct {
  id: string;
  name: string;
  brandName: string | null;
  description: string | null;
  purchaseUrl: string | null;
  storePlatform: string | null;
  priceLabel: string | null;
  createdAt: string;
  category: { name: string };
  seller: { id: string; slug: string; name: string; status: string } | null;
  imageUrls: string[];
}

const SELLER_STATUS: Record<string, string> = {
  UNVERIFIED: "Unverified business",
  PENDING_VERIFICATION: "Verification in progress",
  VERIFIED: "Verified business",
  SUSPENDED: "Suspended",
  CLOSED: "Closed",
};

const ERROR_TEXT: Record<string, string> = {
  CONFLICT_OF_INTEREST: "You belong to this business, so another admin has to decide this listing.",
  invalid_transition: "Another admin already decided this listing.",
  not_found: "This listing is no longer waiting for approval.",
  TWO_FACTOR_REQUIRED: "Verify your second factor to make decisions.",
};

const inputCls = "mt-1.5 block h-10 w-full rounded-md border border-transparent bg-bg px-3.5 text-sm text-text placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary";

/** Admin queue for seller listings that wait in PENDING (unverified businesses). Approve = goes live; reject = removed, with a reason. */
export function ProductApprovalsQueue() {
  const [items, setItems] = useState<PendingProduct[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    setItems(null);
    try {
      setItems((await api<{ items: PendingProduct[] }>("/api/admin/product-approvals")).items);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(p: PendingProduct, decision: "APPROVE" | "REJECT") {
    if (busyId) return;
    if (decision === "REJECT" && reason.trim().length < 3) {
      setMsg({ ok: false, text: "Add a short reason the seller will understand (at least 3 characters)." });
      return;
    }
    setBusyId(p.id);
    setMsg(null);
    try {
      await api(`/api/admin/product-approvals/${encodeURIComponent(p.id)}/decide`, {
        method: "POST",
        body: JSON.stringify(decision === "APPROVE" ? { decision } : { decision, reason: reason.trim() }),
      });
      setItems((xs) => xs?.filter((x) => x.id !== p.id) ?? null);
      setRejecting(null);
      setReason("");
      setMsg({ ok: true, text: decision === "APPROVE" ? `“${p.name}” is now live.` : `“${p.name}” was rejected.` });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setMsg({ ok: false, text: ERROR_TEXT[code ?? ""] ?? "Could not save the decision. Please try again." });
    } finally {
      setBusyId(null);
    }
  }

  if (failed) return <section className="px-4 py-6 md:px-6"><QueueError>Could not load the approval queue. <button type="button" onClick={load} className="ms-2 font-semibold text-link underline">Retry</button></QueueError></section>;
  if (!items) return <section className="px-4 py-6 md:px-6"><QueueLoading label="Loading listings…" /></section>;

  return (
    <section aria-labelledby="pa-h" className="space-y-5 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="pa-h" className="text-2xl font-bold tracking-tight text-text">Product approvals</h1>
          <p className="mt-1 max-w-reading text-sm text-text-muted">
            Listings from businesses that are not verified yet. Check the name, photos and buy link match a real product before it goes live.
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-xs font-semibold text-text shadow-sm hover:bg-bg-subtle">
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>{msg.text}</p>}

      {items.length === 0 ? (
        <div className="rounded-lg bg-surface px-6 py-12 text-center shadow-sm">
          <span className="apx-tile apx-tile-green mx-auto h-11 w-11 rounded-xl"><PackageCheck aria-hidden="true" className="h-5 w-5" /></span>
          <p className="mt-3 text-sm font-semibold text-text">Nothing waiting for approval</p>
          <p className="mt-1 text-xs text-text-muted">New listings from unverified businesses will appear here.</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {items.map((p) => {
            const busy = busyId === p.id;
            return (
              <li key={p.id} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="flex shrink-0 gap-2">
                    {p.imageUrls.length ? p.imageUrls.map((u, i) => (
                      <img key={u} src={u} alt={i === 0 ? p.name : ""} className="h-20 w-20 rounded-md bg-bg-subtle object-contain" />
                    )) : <div className="flex h-20 w-20 items-center justify-center rounded-md bg-bg-subtle text-[11px] text-text-muted">No photo</div>}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-base font-bold text-text">{p.name}</p>
                    <p className="text-xs text-text-muted">
                      {p.seller?.name ?? "Unknown business"} · {SELLER_STATUS[p.seller?.status ?? ""] ?? "Business"} · {p.category.name}
                      {p.priceLabel ? ` · ${p.priceLabel}` : ""} · submitted {new Date(p.createdAt).toISOString().slice(0, 10)}
                    </p>
                    {p.description && <p className="line-clamp-3 text-sm text-text">{p.description}</p>}
                    {p.purchaseUrl && (
                      <a href={p.purchaseUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs font-semibold text-link hover:underline">
                        <ExternalLink aria-hidden="true" className="h-3 w-3" />{p.storePlatform ?? "Store link"}: {new URL(p.purchaseUrl).hostname}
                      </a>
                    )}
                  </div>
                </div>

                {rejecting === p.id ? (
                  <div className="mt-4 border-t border-border pt-4">
                    <label htmlFor={`pa-reason-${p.id}`} className="block text-xs font-semibold text-text-muted">Reason for the seller</label>
                    <input id={`pa-reason-${p.id}`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Photos don't match the product name" className={inputCls} />
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => decide(p, "REJECT")} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-danger px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60">
                        <X aria-hidden="true" className="h-3.5 w-3.5" /> Confirm rejection
                      </button>
                      <button type="button" onClick={() => { setRejecting(null); setReason(""); }} className="inline-flex h-9 items-center rounded-full bg-bg-subtle px-4 text-xs font-semibold text-text hover:bg-border">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex gap-2 border-t border-border pt-4">
                    <button type="button" disabled={busy} onClick={() => decide(p, "APPROVE")} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60">
                      <Check aria-hidden="true" className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button type="button" disabled={busy} onClick={() => { setRejecting(p.id); setReason(""); setMsg(null); }} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-bg-subtle px-4 text-xs font-semibold text-text hover:bg-border disabled:opacity-60">
                      <X aria-hidden="true" className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
