"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  Code2,
  Send,
  Check,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Link2,
  MousePointerClick,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  X,
} from "lucide-react";
import { useT } from "@/i18n/client";
import { AmazonImportCard, amazonThumb, type ImportDraft } from "./AmazonImportCard";
import { BuyerVerdictCard } from "@/components/BuyerVerdictCard";
import { listingQuality } from "@/server/product-listing";
import type { MessageKey } from "@/i18n/en";

export interface SellerProductItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  categoryName: string;
  status: string;
  ratingAverage: number;
  reviewCount: number;
  purchaseUrl: string | null;
  storePlatform: string | null;
  priceLabel: string | null;
  outboundClicks: number;
  thumbUrl: string | null;
  createdAt: string;
}

const CATEGORIES = ["Electronics", "Home & Kitchen", "Fashion", "Beauty", "Software & SaaS", "Gaming", "Books", "Fitness", "Automotive", "General"];
const STORE_PLATFORMS = ["Amazon", "Walmart", "Shopify", "Daraz", "eBay", "Official Store", "Other"];
const inputCls = "mt-1.5 block h-10 w-full rounded-md border border-transparent bg-bg px-3.5 text-sm text-text placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary";
const textareaCls = "mt-1.5 block w-full rounded-md border border-transparent bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary";

/**
 * Shopify / G2 Vendor Hub–grade Product & Outbound Link Manager:
 * - Add products with external Buy Link (Amazon, Walmart, Shopify, Daraz, Official Store), Price, Category & Cloudinary image
 * - Search & status filter (All / Active / Archived)
 * - Track outbound buyer clicks, rating & review count per SKU
 * - Inline Edit & Archive/Restore controls
 */
export function SellerProductsPanel({
  sellerId,
  sellerName,
  canManage,
  products,
  amazonImport = false,
}: {
  sellerId: string;
  sellerName: string;
  canManage: boolean;
  products: SellerProductItem[];
  /** Admin policy: show the "Import from Amazon" box (Admin → Product import). */
  amazonImport?: boolean;
}) {
  const t = useT();
  /** Shopper-friendly names for catalog states (raw enums never reach the UI). */
  const STATUS_LABEL = { ACTIVE: t("sellerProducts.status.ACTIVE"), PENDING: t("sellerProducts.status.PENDING"), ARCHIVED: t("sellerProducts.status.ARCHIVED"), REMOVED: t("sellerProducts.status.REMOVED") } as const;
  const router = useRouter();
  const [openAdd, setOpenAdd] = useState(products.length === 0 && canManage);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "PENDING" | "ARCHIVED">("ALL");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Add form state
  const [name, setName] = useState("");
  const [categoryName, setCategoryName] = useState("Electronics");
  const [storePlatform, setStorePlatform] = useState("Amazon");
  const [purchaseUrl, setPurchaseUrl] = useState("");
  const [priceLabel, setPriceLabel] = useState("");
  const [description, setDescription] = useState("");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const imageFile = imageFiles[0] ?? null;
  const [gtin, setGtin] = useState("");
  const [mpn, setMpn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Amazon import draft: photos the seller keeps (first = cover) and the scraped spec table.
  const [importDraft, setImportDraft] = useState<ImportDraft | null>(null);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);

  function applyDraft(d: ImportDraft) {
    setImportDraft(d);
    setName(d.name);
    setCategoryName(CATEGORIES.includes(d.categoryName) ? d.categoryName : "General");
    setStorePlatform("Amazon");
    setPurchaseUrl(d.purchaseUrl);
    setPriceLabel(d.priceLabel ?? "");
    setDescription(d.description);
    setSelectedImages(d.images.slice(0, 4));
    setImageFiles([]);
    setMpn(d.specs["Item model number"] ?? d.specs["Model Number"] ?? d.specs["Model"] ?? "");
    setError(null);
  }

  function clearDraft() {
    setImportDraft(null);
    setSelectedImages([]);
  }

  function toggleImage(url: string) {
    setSelectedImages((cur) => (cur.includes(url) ? cur.filter((u) => u !== url) : cur.length >= 6 ? cur : [...cur, url]));
  }

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPlatform, setEditPlatform] = useState("Amazon");
  const [editUrl, setEditUrl] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  async function onAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (name.trim().length < 2) {
      setError(t("sellerProducts.err.name"));
      return;
    }
    if (!purchaseUrl.trim()) {
      setError(t("sellerProducts.err.url"));
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("brandName", sellerName);
      fd.append("categoryName", categoryName);
      fd.append("storePlatform", storePlatform);
      fd.append("purchaseUrl", purchaseUrl.trim());
      if (priceLabel.trim()) fd.append("priceLabel", priceLabel.trim());
      if (description.trim()) fd.append("description", description.trim());
      for (const f of imageFiles) fd.append("image", f);
      if (importDraft && selectedImages.length) fd.append("importedImageUrls", JSON.stringify(selectedImages));
      if (importDraft?.externalToken) fd.append("externalToken", importDraft.externalToken);
      if (gtin.trim()) fd.append("gtin", gtin.trim());
      if (mpn.trim()) fd.append("mpn", mpn.trim());
      if (importDraft && Object.keys(importDraft.specs).length) fd.append("specs", JSON.stringify(importDraft.specs));

      const res = await fetch(`/api/sellers/${sellerId}/products`, { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message ?? t("sellerProducts.err.publish"));
        setBusy(false);
        return;
      }
      setName("");
      setPurchaseUrl("");
      setPriceLabel("");
      setDescription("");
      setImageFiles([]);
      setGtin("");
      setMpn("");
      clearDraft();
      setOpenAdd(false);
      setNotice(data.status === "PENDING"
        ? { ok: true, text: t("sellerProducts.notice.pending") }
        : { ok: true, text: t("sellerProducts.notice.published") });
      router.refresh();
    } catch {
      setError(t("sellerProducts.err.network"));
    } finally {
      setBusy(false);
    }
  }

  function startEdit(p: SellerProductItem) {
    setEditingId(p.id);
    setEditName(p.name);
    setEditPlatform(p.storePlatform ?? "Amazon");
    setEditUrl(p.purchaseUrl ?? "");
    setEditPrice(p.priceLabel ?? "");
  }

  async function saveEdit(productId: string) {
    if (editBusy) return;
    setEditBusy(true);
    try {
      const res = await fetch(`/api/sellers/${sellerId}/products/${productId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          storePlatform: editPlatform,
          purchaseUrl: editUrl.trim() || null,
          priceLabel: editPrice.trim() || null,
        }),
      });
      if (res.ok) {
        setEditingId(null);
        setNotice(null);
        router.refresh();
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setNotice({ ok: false, text: data.error?.message ?? t("sellerProducts.err.save") });
      }
    } finally {
      setEditBusy(false);
    }
  }

  async function copyText(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ ok: true, text: done });
    } catch {
      setNotice({ ok: false, text: t("sellerProducts.copyManually", { text }) });
    }
  }

  /** Each click makes a fresh one-time link (one link labels one review); send one to every customer, not only happy ones. */
  async function copyInviteLink(p: SellerProductItem) {
    const res = await fetch(`/api/sellers/${sellerId}/products/${p.id}/invite-link`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
    if (!res.ok || !data.url) {
      setNotice({ ok: false, text: data.error?.message ?? t("sellerProducts.err.invite") });
      return;
    }
    await copyText(data.url, t("sellerProducts.invite.copied"));
  }

  async function toggleStatus(p: SellerProductItem) {
    // ACTIVE/PENDING -> archive (a pending listing is withdrawn); ARCHIVED -> restore (re-approval unless verified).
    const next = p.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED";
    const res = await fetch(`/api/sellers/${sellerId}/products/${p.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    const data = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
    if (!res.ok) {
      setNotice({ ok: false, text: data.error?.message ?? t("sellerProducts.err.update") });
      return;
    }
    setNotice(data.status === "PENDING" ? { ok: true, text: t("sellerProducts.notice.restored") } : null);
    router.refresh();
  }

  const filtered = products.filter((p) => {
    if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return p.name.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q) || (p.storePlatform ?? "").toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <section aria-labelledby="seller-products-h" className="space-y-5">
      {/* Header & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="seller-products-h" className="text-xl font-bold tracking-tight text-text">{t("sellerProducts.h")}</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {t("sellerProducts.lead")}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => { setOpenAdd((v) => !v); setError(null); }}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover"
          >
            {openAdd ? <X aria-hidden="true" className="h-4 w-4" /> : <Plus aria-hidden="true" className="h-4 w-4" />}
            <span>{openAdd ? t("sellerProducts.closeForm") : t("sellerProducts.add")}</span>
          </button>
        )}
      </div>

      {/* Add Product Drawer Card */}
      {openAdd && canManage && (
        <form onSubmit={onAddProduct} noValidate className="space-y-4 rounded-lg bg-surface p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-bold text-text">{t("sellerProducts.form.h")}</h3>
            <span className="text-[11px] font-medium text-text-muted">{t("sellerProducts.form.immediate")}</span>
          </div>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          {amazonImport && <AmazonImportCard sellerId={sellerId} onDraft={applyDraft} />}

          {importDraft && (
            <div className="space-y-3 rounded-lg border border-border bg-bg-subtle/50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-success" />
                <p className="text-xs font-bold text-text">{t("sellerProducts.import.from", { marketplace: importDraft.marketplace })}</p>
                <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-text">{importDraft.asin}</span>
                <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-semibold text-on-primary-subtle">
                  {importDraft.source === "CREATORS_API" ? t("sellerProducts.import.sourceApi") : t("sellerProducts.import.sourcePage")}
                </span>
                {importDraft.aiProvider !== "NONE" && (
                  <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-semibold text-on-primary-subtle">
                    {t("sellerProducts.import.aiCopy", { provider: importDraft.aiProvider === "GEMINI" ? "Gemini" : "Groq" })}
                  </span>
                )}
                {importDraft.rating !== null && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-text">
                    <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current text-star" />
                    {importDraft.rating.toFixed(1)}{importDraft.reviewCount !== null ? ` · ${t("sellerProducts.import.ratings", { count: importDraft.reviewCount.toLocaleString("en-US") })}` : ""}
                  </span>
                )}
                <button type="button" onClick={clearDraft} className="ms-auto text-[11px] font-semibold text-text-muted hover:text-text hover:underline">
                  {t("sellerProducts.import.discard")}
                </button>
              </div>

              {importDraft.duplicate && (
                <p role="alert" className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-[11px] font-medium text-warning">
                  <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t("sellerProducts.import.duplicateBefore")}{" "}
                    <Link href={`/products/${importDraft.duplicate.slug}`} className="font-semibold underline">{importDraft.duplicate.name}</Link>{t("sellerProducts.import.duplicateAfter")}
                  </span>
                </p>
              )}

              {importDraft.images.length > 0 && (
                <fieldset>
                  <legend className="text-[11px] font-semibold text-text-muted">
                    {t("sellerProducts.import.photos", { count: selectedImages.length })}{imageFile ? t("sellerProducts.import.photosReplaced") : ""}
                  </legend>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {importDraft.images.map((url) => {
                      const idx = selectedImages.indexOf(url);
                      const on = idx !== -1;
                      return (
                        <li key={url}>
                          <button
                            type="button"
                            onClick={() => toggleImage(url)}
                            aria-pressed={on}
                            aria-label={on ? (idx === 0 ? t("sellerProducts.import.photoCover") : t("sellerProducts.import.photoN", { n: idx + 1 })) : t("sellerProducts.import.photoAdd")}
                            className={`relative block h-16 w-16 overflow-hidden rounded-xl border-2 bg-white transition-all ${on ? "border-primary shadow-glow" : "border-transparent opacity-60 hover:opacity-100"}`}
                          >
                            <img src={amazonThumb(url)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
                            {on && (
                              <span className="absolute end-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-on-primary">
                                {idx === 0 ? "★" : idx + 1}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              )}

              {importDraft.external && (
                <div>
                  <p className="text-[11px] font-semibold text-text-muted">{t("bv.sellerNote")}</p>
                  <BuyerVerdictCard data={importDraft.external} />
                </div>
              )}

              {Object.keys(importDraft.specs).length > 0 && (
                <details>
                  <summary className="cursor-pointer text-[11px] font-semibold text-link">
                    {t("sellerProducts.import.specs", { count: Object.keys(importDraft.specs).length })}
                  </summary>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 text-[11px] sm:grid-cols-2">
                    {Object.entries(importDraft.specs).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3 border-b border-border/60 py-1">
                        <dt className="text-text-muted">{k}</dt>
                        <dd className="truncate text-end font-semibold text-text" title={v}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-name" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.name")}</label>
              <input id="sp-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("sellerProducts.form.name.ph")} maxLength={120} className={inputCls} />
            </div>
            <div>
              <label htmlFor="sp-cat" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.category")}</label>
              <select id="sp-cat" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className={inputCls}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="sp-platform" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.platform")}</label>
              <select id="sp-platform" value={storePlatform} onChange={(e) => setStorePlatform(e.target.value)} className={inputCls}>
                {STORE_PLATFORMS.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sp-price" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.price")}</label>
              <input id="sp-price" value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} placeholder={t("sellerProducts.form.price.ph")} maxLength={40} className={inputCls} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sp-url" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
                <Link2 aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                <span>{t("sellerProducts.form.url")}</span>
              </label>
              <input
                id="sp-url"
                type="url"
                value={purchaseUrl}
                onChange={(e) => setPurchaseUrl(e.target.value)}
                placeholder="https://www.amazon.com/dp/B09XS7JWHH"
                maxLength={500}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="sp-gtin" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.gtin")}</label>
              <input id="sp-gtin" inputMode="numeric" value={gtin} onChange={(e) => setGtin(e.target.value)} placeholder="e.g. 0194850912345" maxLength={20} className={inputCls} />
            </div>
            <div>
              <label htmlFor="sp-mpn" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.mpn")}</label>
              <input id="sp-mpn" value={mpn} onChange={(e) => setMpn(e.target.value)} placeholder="e.g. 14-fp0013dx" maxLength={64} className={inputCls} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sp-desc" className="block text-xs font-semibold text-text-muted">{t("sellerProducts.form.desc")}</label>
              <textarea id="sp-desc" rows={importDraft ? 8 : 3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("sellerProducts.form.desc.ph")} maxLength={2000} className={textareaCls} />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border-strong bg-bg-subtle/60 px-4 py-3.5 text-xs font-medium text-text-muted transition-colors hover:bg-bg-subtle hover:text-text">
                <ImagePlus aria-hidden="true" className="h-4 w-4 text-link" />
                <span>{imageFiles.length === 1 && imageFile ? t("sellerProducts.form.file", { name: imageFile.name, size: (imageFile.size / (1024 * 1024)).toFixed(1) }) : imageFiles.length > 1 ? t("sellerProducts.form.files", { count: imageFiles.length }) : t("sellerProducts.form.upload")}</span>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => setImageFiles(Array.from(e.target.files ?? []).slice(0, 8))} className="sr-only" />
              </label>
            </div>
          </div>

          {(() => {
            const q = listingQuality({ name, description, photos: imageFiles.length + selectedImages.length, specs: importDraft ? Object.keys(importDraft.specs).length : 0, price: !!priceLabel.trim(), buyLink: !!purchaseUrl.trim(), category: !!categoryName, gtin: !!gtin.trim() });
            return (
              <div className="rounded-lg border border-border bg-bg-subtle/50 p-3" data-testid="listing-quality">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{t("sellerProducts.quality.title")}</span>
                  <span className={q.score >= 80 ? "text-success" : q.score >= 50 ? "text-warning" : "text-danger"}>{q.score}/100</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-subtle"><div className="h-full rounded-full bg-primary" style={{ width: `${q.score}%` }} /></div>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                  {q.checks.map((c) => (
                    <li key={c.key} className={c.ok ? "text-success" : "text-text-muted"}>{c.ok ? "✓" : "○"} {t(`sellerProducts.quality.${c.key}` as MessageKey)}</li>
                  ))}
                </ul>
              </div>
            );
          })()}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpenAdd(false)}
              className="inline-flex h-10 items-center rounded-lg border border-border bg-surface px-4 text-xs font-semibold text-text hover:bg-bg-subtle"
            >
              {t("sellerProducts.cancel")}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {busy ? (importDraft && !imageFile && selectedImages.length ? t("sellerProducts.form.publishingPhotos") : t("sellerProducts.form.publishing")) : t("sellerProducts.form.publish")}
            </button>
          </div>
        </form>
      )}

      {/* Catalog Search & Status Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-3.5 shadow-sm">
        <div className="relative min-w-[200px] flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("sellerProducts.filter.ph")}
            className="h-9 w-full rounded-lg border border-border bg-bg-subtle pe-3 ps-9 text-xs text-text placeholder:text-text-muted focus:border-border-strong focus:bg-surface focus:outline-hidden"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(["ALL", "ACTIVE", "PENDING", "ARCHIVED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === st ? "bg-primary text-on-primary shadow-glow" : "bg-bg text-text-muted hover:bg-primary-subtle hover:text-link"
              }`}
            >
              {st === "ALL" ? t("sellerProducts.filter.all", { count: products.length }) : STATUS_LABEL[st]}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p role={notice.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-xs font-medium ${notice.ok ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>
          {notice.text}
        </p>
      )}

      {/* Rich Shopify-Style Product Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center">
          <Package aria-hidden="true" className="mx-auto h-9 w-9 text-text-muted" strokeWidth={1.5} />
          <p className="mt-3 text-sm font-semibold text-text">
            {products.length === 0 ? t("sellerProducts.empty.none") : t("sellerProducts.empty.noMatch")}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {products.length === 0
              ? t("sellerProducts.empty.noneHint")
              : t("sellerProducts.empty.noMatchHint")}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((p) => {
            const isEditing = editingId === p.id;
            return (
              <li key={p.id} className="rounded-lg bg-surface p-4 shadow-sm transition-all">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {/* Thumbnail */}
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-border bg-bg-subtle">
                    {p.thumbUrl ? (
                      <img src={p.thumbUrl} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-text-muted">
                        <Package aria-hidden="true" className="h-6 w-6" strokeWidth={1.5} />
                      </span>
                    )}
                  </div>

                  {/* Product Info */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {p.status === "ACTIVE" ? (
                        <Link href={`/products/${p.slug}`} className="truncate text-sm font-bold text-text hover:text-link hover:underline">
                          {p.name}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-bold text-text">{p.name}</span>
                      )}
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.status === "ACTIVE" ? "bg-success-bg text-success" : p.status === "PENDING" ? "bg-warning-bg text-warning" : "bg-bg-subtle text-text-muted"}`}>
                        {STATUS_LABEL[p.status as keyof typeof STATUS_LABEL] ?? p.status}
                      </span>
                      {p.storePlatform && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-subtle px-2 py-0.5 text-[10px] font-semibold text-text">
                          <Link2 aria-hidden="true" className="h-2.5 w-2.5 text-link" />
                          {p.storePlatform}
                        </span>
                      )}
                      {p.priceLabel && (
                        <span className="text-xs font-bold text-text">{p.priceLabel}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                      <span>{p.categoryName}</span>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-text">
                        <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current text-star" />
                        {p.ratingAverage.toFixed(1)} {t("sellerProducts.card.reviews", { count: p.reviewCount })}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-link">
                        <MousePointerClick aria-hidden="true" className="h-3.5 w-3.5" />
                        {t("sellerProducts.card.clicks", { count: p.outboundClicks })}
                      </span>
                    </div>

                    {p.purchaseUrl ? (
                      <p className="truncate text-[11px] text-text-muted">
                        {t("sellerProducts.card.buyLink")}{" "}
                        <a href={p.purchaseUrl} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                          {p.purchaseUrl}
                        </a>
                      </p>
                    ) : (
                      <p className="text-[11px] font-medium text-danger">{t("sellerProducts.card.noLink")}</p>
                    )}
                  </div>

                  {/* Quick Management Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.status === "ACTIVE" && (
                      <Link
                        href={`/products/${p.slug}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-bg-subtle px-2.5 text-xs font-semibold text-text hover:bg-surface"
                      >
                        <span>{t("sellerProducts.card.view")}</span>
                        <ExternalLink aria-hidden="true" className="h-3 w-3" />
                      </Link>
                    )}
                    {canManage && p.status !== "REMOVED" && (
                      <>
                        {p.status === "ACTIVE" && (
                          <>
                            <button
                              type="button"
                              onClick={() => void copyInviteLink(p)}
                              title={t("sellerProducts.card.invite.title")}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-text hover:bg-bg-subtle"
                            >
                              <Send aria-hidden="true" className="h-3 w-3" />
                              <span>{t("sellerProducts.card.invite")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => copyText(`<iframe src="${window.location.origin}/embed/products/${p.slug}" title="Customer reviews" width="100%" height="420" style="border:0;max-width:560px" loading="lazy"></iframe>`, t("sellerProducts.card.embed.copied"))}
                              title={t("sellerProducts.card.embed.title")}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-text hover:bg-bg-subtle"
                            >
                              <Code2 aria-hidden="true" className="h-3 w-3" />
                              <span>{t("sellerProducts.card.embed")}</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(p))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-text hover:bg-bg-subtle"
                        >
                          <Pencil aria-hidden="true" className="h-3 w-3" />
                          <span>{t("sellerProducts.card.edit")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(p)}
                          title={p.status === "ARCHIVED" ? t("sellerProducts.card.restore.title") : p.status === "PENDING" ? t("sellerProducts.card.withdraw.title") : t("sellerProducts.card.archive.title")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-text-muted hover:bg-bg-subtle hover:text-text"
                        >
                          {p.status === "ARCHIVED" ? <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" /> : <Archive aria-hidden="true" className="h-3.5 w-3.5" />}
                          <span className="hidden sm:inline">{p.status === "ARCHIVED" ? t("sellerProducts.card.restore") : p.status === "PENDING" ? t("sellerProducts.card.withdraw") : t("sellerProducts.card.archive")}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Edit Panel */}
                {isEditing && (
                  <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-text-muted">{t("sellerProducts.edit.name")}</label>
                      <input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputCls} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-text-muted">{t("sellerProducts.edit.platform")}</label>
                        <select value={editPlatform} onChange={(e) => setEditPlatform(e.target.value)} className={inputCls}>
                          {STORE_PLATFORMS.map((st) => <option key={st} value={st}>{st}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-text-muted">{t("sellerProducts.edit.price")}</label>
                        <input value={editPrice} onChange={(e) => setEditPrice(e.target.value)} placeholder="$49.99" className={inputCls} />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-text-muted">{t("sellerProducts.edit.url")}</label>
                      <input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} placeholder="https://amazon.com/dp/..." className={inputCls} />
                    </div>
                    <div className="flex justify-end gap-2 sm:col-span-2">
                      <button type="button" onClick={() => setEditingId(null)} className="h-9 rounded-lg border border-border px-3 text-xs font-semibold text-text">{t("sellerProducts.cancel")}</button>
                      <button
                        type="button"
                        disabled={editBusy}
                        onClick={() => saveEdit(p.id)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
                      >
                        <Check aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{editBusy ? t("sellerProducts.edit.saving") : t("sellerProducts.edit.save")}</span>
                      </button>
                    </div>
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
