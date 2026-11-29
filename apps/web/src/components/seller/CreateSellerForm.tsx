"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, Globe, Mail, MapPin, Tag } from "lucide-react";

const INDUSTRIES = [
  "Electronics & Gadgets",
  "Fashion & Apparel",
  "Software & SaaS",
  "Beauty & Personal Care",
  "Home & Kitchen",
  "Health & Fitness",
  "Digital Services",
  "Automotive",
  "Other",
];

const inputCls = "mt-1.5 block h-11 w-full rounded-lg border border-transparent bg-bg-subtle px-3.5 text-sm text-text transition-colors placeholder:text-text-muted/80 focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus motion-reduce:transition-none";
const textareaCls = "mt-1.5 block w-full rounded-lg border border-transparent bg-bg-subtle px-3.5 py-2.5 text-sm text-text transition-colors placeholder:text-text-muted/80 focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus motion-reduce:transition-none";

/** Real-world brand & seller onboarding form (Shopify / Trustpilot Business / ApexFans aesthetic). */
export function CreateSellerForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState(INDUSTRIES[0]!);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [country, setCountry] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (name.trim().length < 2) {
      setError("Enter your brand or business name (at least 2 characters).");
      return;
    }

    // Auto-normalize website URL (e.g. "bokasha.com" -> "https://bokasha.com")
    let cleanUrl = websiteUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}`;
    }

    // Compose clean structured brand profile description
    const metaParts = [
      `Industry: ${industry}`,
      country.trim() ? `Region: ${country.trim()}` : null,
      supportEmail.trim() ? `Support: ${supportEmail.trim()}` : null,
    ].filter(Boolean);
    const fullDescription = [description.trim(), metaParts.join(" · ")].filter(Boolean).join("\n\n").slice(0, 2000);

    setBusy(true);
    try {
      const res = await fetch("/api/sellers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          ...(cleanUrl ? { websiteUrl: cleanUrl } : {}),
          ...(fullDescription ? { description: fullDescription } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
      if (!res.ok || !data.id) {
        setError(data.error?.message ?? "Could not create brand account. Check your details and try again.");
        setBusy(false);
        return;
      }
      router.push(`/seller/${data.id}`);
      router.refresh();
    } catch {
      setError("Network error while creating brand account.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="s-name" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
            <Building2 aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Brand / Business name *</span>
          </label>
          <input id="s-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bokasha Technologies" maxLength={120} required className={inputCls} />
        </div>

        <div>
          <label htmlFor="s-industry" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
            <Tag aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Industry / Category</span>
          </label>
          <select id="s-industry" value={industry} onChange={(e) => setIndustry(e.target.value)} className={inputCls}>
            {INDUSTRIES.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
          </select>
        </div>

        <div>
          <label htmlFor="s-country" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Country / Region</span>
          </label>
          <input id="s-country" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="e.g. Pakistan, UAE, US" maxLength={60} className={inputCls} />
        </div>

        <div>
          <label htmlFor="s-url" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
            <Globe aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Official website</span>
          </label>
          <input id="s-url" type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="bokasha.com" maxLength={255} className={inputCls} />
        </div>

        <div>
          <label htmlFor="s-email" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
            <Mail aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Customer support email</span>
          </label>
          <input id="s-email" type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="support@bokasha.com" maxLength={120} className={inputCls} />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="s-desc" className="block text-xs font-semibold text-text-muted">About your brand</label>
          <textarea id="s-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell customers what your brand builds, sells, and stands for…" maxLength={1500} className={textareaCls} />
        </div>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {busy ? "Creating brand hub…" : "Create Seller Account"}
      </button>
    </form>
  );
}
