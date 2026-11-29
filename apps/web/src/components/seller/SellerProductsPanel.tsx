"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  Check,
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
const inputCls = "mt-1.5 block h-10 w-full rounded-lg border border-transparent bg-bg-subtle px-3.5 text-sm text-text placeholder:text-text-muted/80 focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus";
const textareaCls = "mt-1.5 block w-full rounded-lg border border-transparent bg-bg-subtle px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted/80 focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus";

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
}: {
  sellerId: string;
  sellerName: string;
  canManage: boolean;
  products: SellerProductItem[];
}) {
  const router = useRouter();
  const [openAdd, setOpenAdd] = useState(products.length === 0 && canManage);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");

  // Add form state
  const [name, setName] = useState("");
  const [categoryName, setCategoryName] = useState("Electronics");
  const [storePlatform, setStorePlatform] = useState("Amazon");
  const [purchaseUrl, setPurchaseUrl] = useState("");
  const [priceLabel, setPriceLabel] = useState("");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      setError("Enter a product name (at least 2 characters).");
      return;
    }
    if (!purchaseUrl.trim()) {
      setError("Add the external product link (e.g. Amazon, Walmart, Shopify, or Official Store URL) so buyers can visit your store.");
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
      if (imageFile) fd.append("image", imageFile);

      const res = await fetch(`/api/sellers/${sellerId}/products`, { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message ?? "Could not publish product.");
        setBusy(false);
        return;
      }
      setName("");
      setPurchaseUrl("");
      setPriceLabel("");
      setDescription("");
      setImageFile(null);
      setOpenAdd(false);
      router.refresh();
    } catch {
      setError("Network error while adding product.");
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
        router.refresh();
      }
    } finally {
      setEditBusy(false);
    }
  }

  async function toggleStatus(p: SellerProductItem) {
    const next = p.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";
    const res = await fetch(`/api/sellers/${sellerId}/products/${p.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) router.refresh();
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
          <h2 id="seller-products-h" className="text-xl font-bold tracking-tight text-text">Products &amp; Store Links</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            List products with direct buy links to Amazon, Walmart, Shopify, or your store — buyers click straight through and you track every click.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => { setOpenAdd((v) => !v); setError(null); }}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover"
          >
            {openAdd ? <X aria-hidden="true" className="h-4 w-4" /> : <Plus aria-hidden="true" className="h-4 w-4" />}
            <span>{openAdd ? "Close form" : "Add Product"}</span>
          </button>
        )}
      </div>

      {/* Add Product Drawer Card */}
      {openAdd && canManage && (
        <form onSubmit={onAddProduct} noValidate className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-bold text-text">Add new product listing</h3>
            <span className="text-[11px] font-medium text-text-muted">Published immediately to catalog</span>
          </div>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-name" className="block text-xs font-semibold text-text-muted">Product name *</label>
              <input id="sp-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sony WH-1000XM5 Wireless Headphones" maxLength={120} className={inputCls} />
            </div>
            <div>
              <label htmlFor="sp-cat" className="block text-xs font-semibold text-text-muted">Category</label>
              <select id="sp-cat" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className={inputCls}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="sp-platform" className="block text-xs font-semibold text-text-muted">Where is it sold? *</label>
              <select id="sp-platform" value={storePlatform} onChange={(e) => setStorePlatform(e.target.value)} className={inputCls}>
                {STORE_PLATFORMS.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sp-price" className="block text-xs font-semibold text-text-muted">Display price (optional)</label>
              <input id="sp-price" value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} placeholder="e.g. $49.99 or Rs 14,500" maxLength={40} className={inputCls} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sp-url" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
                <Link2 aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                <span>Product buy link (Amazon / Walmart / Shopify / Store URL) *</span>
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

            <div className="sm:col-span-2">
              <label htmlFor="sp-desc" className="block text-xs font-semibold text-text-muted">Product highlights (optional)</label>
              <textarea id="sp-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Key specs, warranty info, and what makes this product great…" maxLength={2000} className={textareaCls} />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border-strong bg-bg-subtle/60 px-4 py-3.5 text-xs font-medium text-text-muted transition-colors hover:bg-bg-subtle hover:text-text">
                <ImagePlus aria-hidden="true" className="h-4 w-4 text-primary" />
                <span>{imageFile ? `${imageFile.name} (${(imageFile.size / (1024 * 1024)).toFixed(1)} MB · auto-optimized)` : "Upload product cover photo (JPEG, PNG, WebP · compressed automatically)"}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setImageFile(e.target.files?.[0] ?? null)} className="sr-only" />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpenAdd(false)}
              className="inline-flex h-10 items-center rounded-lg border border-border bg-surface px-4 text-xs font-semibold text-text hover:bg-bg-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {busy ? "Publishing…" : "Publish Product"}
            </button>
          </div>
        </form>
      )}

      {/* Catalog Search & Status Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by product name, category, or store…"
            className="h-9 w-full rounded-lg border border-border bg-bg-subtle pe-3 ps-9 text-xs text-text placeholder:text-text-muted focus:border-border-strong focus:bg-surface focus:outline-hidden"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(["ALL", "ACTIVE", "ARCHIVED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === st ? "bg-text text-bg" : "bg-bg-subtle text-text-muted hover:text-text"
              }`}
            >
              {st === "ALL" ? `All (${products.length})` : st === "ACTIVE" ? "Active" : "Archived"}
            </button>
          ))}
        </div>
      </div>

      {/* Rich Shopify-Style Product Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center">
          <Package aria-hidden="true" className="mx-auto h-9 w-9 text-text-muted" strokeWidth={1.5} />
          <p className="mt-3 text-sm font-semibold text-text">
            {products.length === 0 ? "No products listed yet" : "No matching products"}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {products.length === 0
              ? "Click 'Add Product' above to list your first product with a direct buy link."
              : "Try clearing your search or status filter."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((p) => {
            const isEditing = editingId === p.id;
            return (
              <li key={p.id} className="rounded-2xl border border-border bg-surface p-4 shadow-xs transition-all hover:border-border-strong">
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
                      <Link href={`/products/${p.slug}`} className="truncate text-sm font-bold text-text hover:text-primary hover:underline">
                        {p.name}
                      </Link>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.status === "ACTIVE" ? "bg-success-bg text-success" : "bg-bg-subtle text-text-muted"}`}>
                        {p.status}
                      </span>
                      {p.storePlatform && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-subtle px-2 py-0.5 text-[10px] font-semibold text-text">
                          <Link2 aria-hidden="true" className="h-2.5 w-2.5 text-primary" />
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
                        {p.ratingAverage.toFixed(1)} ({p.reviewCount} reviews)
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-primary">
                        <MousePointerClick aria-hidden="true" className="h-3.5 w-3.5" />
                        {p.outboundClicks} store clicks
                      </span>
                    </div>

                    {p.purchaseUrl ? (
                      <p className="truncate text-[11px] text-text-muted">
                        Buy link:{" "}
                        <a href={p.purchaseUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                          {p.purchaseUrl}
                        </a>
                      </p>
                    ) : (
                      <p className="text-[11px] font-medium text-danger">No buy link set — click Edit to add your store link</p>
                    )}
                  </div>

                  {/* Quick Management Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/products/${p.slug}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-bg-subtle px-2.5 text-xs font-semibold text-text hover:bg-surface"
                    >
                      <span>View</span>
                      <ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </Link>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(p))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-text hover:bg-bg-subtle"
                        >
                          <Pencil aria-hidden="true" className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(p)}
                          title={p.status === "ACTIVE" ? "Archive product" : "Restore product"}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-text-muted hover:bg-bg-subtle hover:text-text"
                        >
                          {p.status === "ACTIVE" ? <Archive aria-hidden="true" className="h-3.5 w-3.5" /> : <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />}
                          <span className="hidden sm:inline">{p.status === "ACTIVE" ? "Archive" : "Restore"}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Edit Panel */}
                {isEditing && (
                  <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-text-muted">Product name</label>
                      <input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputCls} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-text-muted">Store platform</label>
                        <select value={editPlatform} onChange={(e) => setEditPlatform(e.target.value)} className={inputCls}>
                          {STORE_PLATFORMS.map((st) => <option key={st} value={st}>{st}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-text-muted">Price</label>
                        <input value={editPrice} onChange={(e) => setEditPrice(e.target.value)} placeholder="$49.99" className={inputCls} />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-text-muted">Product buy link URL</label>
                      <input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} placeholder="https://amazon.com/dp/..." className={inputCls} />
                    </div>
                    <div className="flex justify-end gap-2 sm:col-span-2">
                      <button type="button" onClick={() => setEditingId(null)} className="h-9 rounded-lg border border-border px-3 text-xs font-semibold text-text">Cancel</button>
                      <button
                        type="button"
                        disabled={editBusy}
                        onClick={() => saveEdit(p.id)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
                      >
                        <Check aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{editBusy ? "Saving…" : "Save changes"}</span>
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
