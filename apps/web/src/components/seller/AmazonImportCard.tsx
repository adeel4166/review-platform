"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, DownloadCloud, Loader2, Sparkles } from "lucide-react";
import type { ImportDraft } from "@/server/product-import/types";

export type { ImportDraft };

/** Mirrors MARKETPLACES in server/product-import/amazon.ts (client bundle stays free of server code). */
export const AMAZON_MARKETPLACES: readonly (readonly [string, string, string])[] = [
  ["US", "amazon.com", "United States"], ["UK", "amazon.co.uk", "United Kingdom"], ["CA", "amazon.ca", "Canada"],
  ["DE", "amazon.de", "Germany"], ["FR", "amazon.fr", "France"], ["IT", "amazon.it", "Italy"], ["ES", "amazon.es", "Spain"],
  ["NL", "amazon.nl", "Netherlands"], ["SE", "amazon.se", "Sweden"], ["PL", "amazon.pl", "Poland"], ["BE", "amazon.com.be", "Belgium"],
  ["IN", "amazon.in", "India"], ["AE", "amazon.ae", "United Arab Emirates"], ["SA", "amazon.sa", "Saudi Arabia"],
  ["AU", "amazon.com.au", "Australia"], ["JP", "amazon.co.jp", "Japan"], ["MX", "amazon.com.mx", "Mexico"],
  ["BR", "amazon.com.br", "Brazil"], ["TR", "amazon.com.tr", "Türkiye"], ["SG", "amazon.sg", "Singapore"],
];

/** Detects the marketplace from a pasted storefront URL so the selector follows the link. */
function marketplaceFromInput(raw: string): string | null {
  const m = /(?:^|\/\/)(?:www\.|smile\.|m\.)?(amazon\.[a-z.]+)/i.exec(raw.trim());
  if (!m) return null;
  const host = m[1]!.toLowerCase().replace(/\.$/, "");
  return AMAZON_MARKETPLACES.find(([, d]) => d === host)?.[0] ?? null;
}

/** Small Amazon CDN rendition for preview thumbnails (the full-size original is what gets published). */
export const amazonThumb = (url: string) => url.replace(/\.(jpe?g|png|webp)$/i, "._AC_SX160_.$1");

const STEPS = ["Finding the product on Amazon…", "Reading title, price, photos and specs…", "Writing a clean listing…"];

const inputCls = "block h-11 w-full rounded-md border border-transparent bg-bg px-3.5 text-sm text-text placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary";

/**
 * "Import from Amazon": the seller pastes a product link, short link or ASIN; the server fetches the product (official
 * Creators API or ScraperAPI) and AI-written copy, and the draft pre-fills the product form for review before publishing.
 */
export function AmazonImportCard({ sellerId, onDraft }: { sellerId: string; onDraft: (d: ImportDraft) => void }) {
  const [input, setInput] = useState("");
  const [marketplace, setMarketplace] = useState("US");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function onInput(v: string) {
    setInput(v);
    const detected = marketplaceFromInput(v);
    if (detected) setMarketplace(detected);
  }

  async function fetchDraft() {
    if (busy) return;
    if (!input.trim()) {
      setError("Paste an Amazon product link or a 10-character ASIN.");
      return;
    }
    setBusy(true);
    setError(null);
    setStep(0);
    timer.current = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 4000);
    try {
      const res = await fetch(`/api/sellers/${sellerId}/products/import`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: input.trim(), marketplace }),
      });
      const data = (await res.json().catch(() => null)) as (ImportDraft & { error?: { message?: string } }) | null;
      if (!res.ok || !data || data.error) {
        setError(data?.error?.message ?? "Could not import this product. Please try again.");
        return;
      }
      onDraft(data);
      setInput("");
    } catch {
      setError("Network error while contacting Amazon. Please try again.");
    } finally {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-primary/25 bg-primary-subtle/40 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="apx-tile apx-tile-purple h-10 w-10 shrink-0 rounded-xl"><DownloadCloud aria-hidden="true" className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-text">Import from Amazon</h4>
          <p className="mt-0.5 text-xs text-text-muted">
            Paste a product link, an amzn.to short link or an ASIN. We fill in the name, description, price, photos and specs; you review everything before publishing.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
        <label htmlFor="ai-input" className="sr-only">Amazon product link or ASIN</label>
        <input
          id="ai-input"
          value={input}
          onChange={(e) => onInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void fetchDraft(); } }}
          placeholder="Amazon link or ASIN, e.g. B09XS7JWHH"
          maxLength={2000}
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          className={inputCls}
        />
        <label htmlFor="ai-market" className="sr-only">Amazon marketplace</label>
        <select id="ai-market" value={marketplace} onChange={(e) => setMarketplace(e.target.value)} disabled={busy} className={inputCls} title="Marketplace for a bare ASIN (links set it automatically)">
          {AMAZON_MARKETPLACES.map(([code, domain]) => <option key={code} value={code}>{code} · {domain}</option>)}
        </select>
        <button
          type="button"
          onClick={() => void fetchDraft()}
          disabled={busy}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-70"
        >
          {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Sparkles aria-hidden="true" className="h-4 w-4" />}
          <span>{busy ? "Importing…" : "Fetch details"}</span>
        </button>
      </div>

      <p role="status" aria-live="polite" className="mt-2 min-h-[1rem] text-[11px] font-medium text-link">{busy ? STEPS[step] : ""}</p>
      {error && (
        <p role="alert" className="mt-1 flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
          <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
