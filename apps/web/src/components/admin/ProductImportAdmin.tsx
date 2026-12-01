"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Bot, CheckCircle2, Globe2, RefreshCw, Save, ShieldCheck, Sparkles, XCircle, Zap } from "lucide-react";
import { ApiError, api } from "@/lib/upload";
import { QueueError, QueueLoading } from "./QueueStates";

/** Mirrors MARKETPLACES in server/product-import/amazon.ts (kept local so the client bundle stays free of server code). */
const MARKETPLACES: readonly (readonly [string, string])[] = [
  ["US", "amazon.com"], ["UK", "amazon.co.uk"], ["CA", "amazon.ca"], ["DE", "amazon.de"], ["FR", "amazon.fr"], ["IT", "amazon.it"],
  ["ES", "amazon.es"], ["NL", "amazon.nl"], ["SE", "amazon.se"], ["PL", "amazon.pl"], ["BE", "amazon.com.be"], ["IN", "amazon.in"],
  ["AE", "amazon.ae"], ["SA", "amazon.sa"], ["AU", "amazon.com.au"], ["JP", "amazon.co.jp"], ["MX", "amazon.com.mx"], ["BR", "amazon.com.br"],
  ["TR", "amazon.com.tr"], ["SG", "amazon.sg"],
];

interface Settings {
  enabled: boolean;
  officialApiEnabled: boolean;
  scraperEnabled: boolean;
  aiEnhanceEnabled: boolean;
  geminiDailyLimit: number;
  sellerDailyLimit: number;
  appendPartnerTag: boolean;
  partnerTags: Record<string, string>;
  updatedAt: string | null;
}
interface Providers { creatorsApiMarketplaces: string[]; scraperApi: boolean; gemini: boolean; geminiModel: string; groq: boolean }
interface Stats { total: number; success: number; failed: number; gemini: number; groq: number; creatorsApi: number; scraperApi: number; direct: number }
interface RecentRow {
  id: string; asin: string; marketplace: string; source: string | null; aiProvider: string; status: string; errorCode: string | null;
  durationMs: number; createdAt: string; seller: { id: string; name: string };
}
interface Payload { settings: Settings; providers: Providers; stats: Stats; recent: RecentRow[] }

const inputCls = "mt-1.5 block h-10 w-full rounded-md border border-transparent bg-bg px-3.5 text-sm text-text placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary";
const SOURCE_LABEL: Record<string, string> = { CREATORS_API: "Official API", SCRAPER_API: "ScraperAPI", DIRECT: "Direct" };
const AI_LABEL: Record<string, string> = { GEMINI: "Gemini", GROQ: "Groq", NONE: "—" };

function Switch({ id, checked, onChange, label, hint }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p id={`${id}-l`} className="text-sm font-semibold text-text">{label}</p>
        <p id={`${id}-h`} className="mt-0.5 text-xs text-text-muted">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={`${id}-h`}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${checked ? "bg-primary" : "bg-border-strong"}`}
      >
        <span aria-hidden="true" className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

function ProviderCard({ tile, icon: Icon, name, ok, detail, env }: { tile: string; icon: typeof Zap; name: string; ok: boolean; detail: string; env: string }) {
  return (
    <div className="rounded-lg bg-surface p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className={`apx-tile ${tile} h-10 w-10 rounded-xl`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ok ? "bg-success-bg text-success" : "bg-bg-subtle text-text-muted"}`}>
          {ok ? <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> : <XCircle aria-hidden="true" className="h-3.5 w-3.5" />}
          {ok ? "Configured" : "Not configured"}
        </span>
      </div>
      <p className="mt-3 text-sm font-bold text-text">{name}</p>
      <p className="mt-0.5 text-xs text-text-muted">{detail}</p>
      <p className="mt-2 truncate font-mono text-[10.5px] text-text-muted" title={env}>{env}</p>
    </div>
  );
}

/**
 * Admin control centre for the seller "Import from Amazon" feature: routing policy, quotas, AI copy, Associate tags,
 * provider status (configured yes/no only; secrets never reach the browser) and the latest imports.
 */
export function ProductImportAdmin() {
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const d = await api<Payload>("/api/admin/product-import");
      setData(d);
      setForm(d.settings);
    } catch (e) {
      setFailed(e instanceof ApiError && e.code === "TWO_FACTOR_REQUIRED" ? "Two-factor authentication is required for admin settings." : e instanceof ApiError && e.status === 403 ? "Only admins can manage product import." : "Could not load import settings.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setMsg(null);
    try {
      const partnerTags = Object.fromEntries(Object.entries(form.partnerTags).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
      const res = await api<{ settings: Settings }>("/api/admin/product-import", {
        method: "PUT",
        body: JSON.stringify({
          enabled: form.enabled, officialApiEnabled: form.officialApiEnabled, scraperEnabled: form.scraperEnabled, aiEnhanceEnabled: form.aiEnhanceEnabled,
          geminiDailyLimit: form.geminiDailyLimit, sellerDailyLimit: form.sellerDailyLimit, appendPartnerTag: form.appendPartnerTag, partnerTags,
        }),
      });
      setForm(res.settings);
      setData((d) => (d ? { ...d, settings: res.settings } : d));
      setMsg({ ok: true, text: "Import settings saved." });
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof ApiError && e2.code === "validation_error" ? "Check the limits and Associate tags (letters, digits and dashes only)." : "Could not save settings. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  if (failed) return <section className="px-4 py-6 md:px-6"><QueueError>{failed} <button type="button" onClick={load} className="ms-2 font-semibold text-link underline">Retry</button></QueueError></section>;
  if (!data || !form) return <section className="px-4 py-6 md:px-6"><QueueLoading label="Loading import settings…" /></section>;

  const { providers, stats, recent } = data;
  const official = providers.creatorsApiMarketplaces;
  const geminiPct = form.geminiDailyLimit > 0 ? Math.min(100, Math.round((stats.gemini / form.geminiDailyLimit) * 100)) : 100;

  return (
    <section aria-labelledby="pi-h" className="space-y-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="pi-h" className="text-2xl font-bold tracking-tight text-text">Amazon product import</h1>
          <p className="mt-1 max-w-reading text-sm text-text-muted">
            Sellers paste an Amazon link or ASIN and get a ready-to-edit listing. Configure sources, AI copy and limits here; API keys stay in the server environment.
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-xs font-semibold text-text shadow-sm hover:bg-bg-subtle">
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* Provider status */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ProviderCard tile="apx-tile-purple" icon={ShieldCheck} name="Amazon Creators API" ok={official.length > 0}
          detail={official.length ? `Official data for ${official.join(", ")}` : "Official API for e.g. Amazon France"} env="<CC>_AMAZON_CREDENTIAL_ID / _SECRET / _PARTNER_TAG" />
        <ProviderCard tile="apx-tile-blue" icon={Globe2} name="ScraperAPI" ok={providers.scraperApi}
          detail={providers.scraperApi ? "All other marketplaces + API fallback" : "Direct requests (often blocked by Amazon)"} env="SCRAPER_API_KEY" />
        <ProviderCard tile="apx-tile-green" icon={Sparkles} name="Google Gemini" ok={providers.gemini}
          detail={`${stats.gemini} / ${form.geminiDailyLimit} listings in 24 h · ${providers.geminiModel}`} env="GEMINI_API_KEY" />
        <ProviderCard tile="apx-tile-orange" icon={Bot} name="Groq (fallback)" ok={providers.groq}
          detail={`${stats.groq} ${stats.groq === 1 ? "listing" : "listings"} in 24 h after the Gemini limit`} env="GROQ_API_KEY" />
      </div>

      {/* 24 h activity */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Imports (24 h)", stats.total, "text-text"],
          ["Successful", stats.success, "text-success"],
          ["Failed", stats.failed, stats.failed ? "text-danger" : "text-text"],
        ].map(([label, value, cls]) => (
          <div key={String(label)} className="rounded-lg bg-surface p-4 shadow-sm">
            <p className="text-xs font-semibold text-text-muted">{label}</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${cls}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Settings */}
        <form onSubmit={save} noValidate className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-base font-bold text-text">Import policy</h2>
            {form.updatedAt && <span className="text-[11px] text-text-muted">Last saved {new Date(form.updatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC</span>}
          </div>

          <div className="divide-y divide-border">
            <Switch id="pi-enabled" checked={form.enabled} onChange={(v) => set("enabled", v)} label="Allow sellers to import from Amazon" hint="Shows the “Import from Amazon” box on the seller product form." />
            <Switch id="pi-official" checked={form.officialApiEnabled} onChange={(v) => set("officialApiEnabled", v)} label="Use the official Creators API where configured" hint="Marketplaces with credentials (e.g. FR) use Amazon's official data first; failures fall back to scraping." />
            <Switch id="pi-scraper" checked={form.scraperEnabled} onChange={(v) => set("scraperEnabled", v)} label="Allow scraping for other marketplaces" hint="Uses ScraperAPI when SCRAPER_API_KEY is set, otherwise a direct request." />
            <Switch id="pi-ai" checked={form.aiEnhanceEnabled} onChange={(v) => set("aiEnhanceEnabled", v)} label="Write listing copy with AI" hint="Clean title, overview, highlights and category. Gemini first, Groq after the Gemini limit or a rate limit." />
            <Switch id="pi-tag" checked={form.appendPartnerTag} onChange={(v) => set("appendPartnerTag", v)} label="Add platform Associate tag to buy links" hint="Imported Amazon links get ?tag=<your tag> for the product's marketplace." />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pi-seller-limit" className="block text-xs font-semibold text-text-muted">Imports per seller (24 h)</label>
              <input id="pi-seller-limit" type="number" min={1} max={1000} value={form.sellerDailyLimit} onChange={(e) => set("sellerDailyLimit", Math.max(1, Number.parseInt(e.target.value || "1", 10)))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="pi-gemini-limit" className="block text-xs font-semibold text-text-muted">Gemini calls before Groq (24 h)</label>
              <input id="pi-gemini-limit" type="number" min={0} max={10000} value={form.geminiDailyLimit} onChange={(e) => set("geminiDailyLimit", Math.max(0, Number.parseInt(e.target.value || "0", 10)))} className={inputCls} />
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-subtle" aria-hidden="true">
                <div className={`h-full rounded-full ${geminiPct >= 100 ? "bg-danger" : "bg-primary"}`} style={{ width: `${geminiPct}%` }} />
              </div>
            </div>
          </div>

          <fieldset className="mt-5">
            <legend className="text-xs font-semibold text-text-muted">Amazon Associate tags (optional)</legend>
            <p className="mt-0.5 text-[11px] text-text-muted">Used for affiliate buy links and as the Creators API partner tag (overrides <span className="font-mono">&lt;CC&gt;_AMAZON_PARTNER_TAG</span>).</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {MARKETPLACES.map(([code, domain]) => (
                <div key={code}>
                  <label htmlFor={`pi-tag-${code}`} className="flex items-center justify-between text-[11px] font-semibold text-text-muted">
                    <span>{code}</span><span className="font-normal">{domain}</span>
                  </label>
                  <input
                    id={`pi-tag-${code}`}
                    value={form.partnerTags[code] ?? ""}
                    onChange={(e) => set("partnerTags", { ...form.partnerTags, [code]: e.target.value })}
                    placeholder="yourtag-21"
                    maxLength={40}
                    className={`${inputCls} h-9 text-xs`}
                  />
                </div>
              ))}
            </div>
          </fieldset>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            <p role={msg?.ok === false ? "alert" : "status"} className={`me-auto text-xs font-medium ${msg?.ok === false ? "text-danger" : "text-success"}`}>{msg?.text ?? ""}</p>
            <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60">
              <Save aria-hidden="true" className="h-4 w-4" />
              {saving ? "Saving…" : "Save settings"}
            </button>
          </div>
        </form>

        {/* Routing explainer */}
        <aside className="h-fit rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="text-base font-bold text-text">How an import is routed</h2>
          <ol className="mt-3 space-y-3 text-xs text-text-muted">
            <li className="flex gap-2.5"><span className="apx-tile apx-tile-purple h-6 w-6 shrink-0 rounded-full text-[11px] font-bold">1</span><span>Link, short link (amzn.to) or ASIN is resolved to an ASIN + marketplace. Only Amazon hosts are ever requested.</span></li>
            <li className="flex gap-2.5"><span className="apx-tile apx-tile-purple h-6 w-6 shrink-0 rounded-full text-[11px] font-bold">2</span><span>Marketplaces with Creators API credentials ({official.length ? official.join(", ") : "none yet"}) use official data; everything else goes through ScraperAPI.</span></li>
            <li className="flex gap-2.5"><span className="apx-tile apx-tile-purple h-6 w-6 shrink-0 rounded-full text-[11px] font-bold">3</span><span>AI writes the listing: Gemini until {form.geminiDailyLimit} calls in 24 h or a rate limit, then Groq. Without AI the Amazon text is used.</span></li>
            <li className="flex gap-2.5"><span className="apx-tile apx-tile-purple h-6 w-6 shrink-0 rounded-full text-[11px] font-bold">4</span><span>The seller reviews and edits the draft; chosen photos are re-hosted on our CDN when they publish.</span></li>
          </ol>
          {!providers.scraperApi && official.length === 0 && (
            <p className="mt-4 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-bg px-3 py-2.5 text-[11px] font-medium text-warning">
              <AlertCircle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
              No import provider is configured. Imports will try direct requests, which Amazon usually blocks.
            </p>
          )}
        </aside>
      </div>

      {/* Recent imports */}
      <div className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-text">Latest imports</h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-text-muted">No imports yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto" role="region" aria-label="Latest imports" tabIndex={0}>
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pe-3 font-semibold">When (UTC)</th>
                  <th scope="col" className="py-2 pe-3 font-semibold">Seller</th>
                  <th scope="col" className="py-2 pe-3 font-semibold">ASIN</th>
                  <th scope="col" className="py-2 pe-3 font-semibold">Source</th>
                  <th scope="col" className="py-2 pe-3 font-semibold">AI</th>
                  <th scope="col" className="py-2 pe-3 font-semibold">Result</th>
                  <th scope="col" className="py-2 text-end font-semibold">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pe-3 tabular-nums text-text-muted">{r.createdAt.slice(0, 16).replace("T", " ")}</td>
                    <td className="max-w-[12rem] truncate py-2.5 pe-3 font-semibold text-text">{r.seller.name}</td>
                    <td className="py-2.5 pe-3 font-mono text-text">{r.asin} <span className="text-text-muted">· {r.marketplace}</span></td>
                    <td className="py-2.5 pe-3 text-text">{r.source ? SOURCE_LABEL[r.source] ?? r.source : "—"}</td>
                    <td className="py-2.5 pe-3 text-text">{AI_LABEL[r.aiProvider] ?? r.aiProvider}</td>
                    <td className="py-2.5 pe-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.status === "SUCCESS" ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>
                        {r.status === "SUCCESS" ? "Imported" : r.errorCode ? `Failed · ${r.errorCode.replace(/_/g, " ")}` : "Failed"}
                      </span>
                    </td>
                    <td className="py-2.5 text-end tabular-nums text-text-muted">{(r.durationMs / 1000).toFixed(1)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
