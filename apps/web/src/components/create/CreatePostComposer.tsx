"use client";

import { useEffect, useRef, useState } from "react";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Film, Globe, Hash, ImagePlus, MapPin, Plus, SlidersHorizontal, Sparkles, Star, Upload, X } from "lucide-react";
import { Avatar } from "../ui/Avatar";

interface ProductOption {
  id: string;
  name: string;
  brandName: string | null;
  category: { name: string };
}

type StudioMode = "PHOTO" | "REEL" | "REVIEW";
type AspectKey = "square" | "portrait" | "wide" | "original";

const MAX_PHOTO_MB = 10;
const MAX_VIDEO_MB = 50;
const CATEGORIES = ["Electronics", "Home & Kitchen", "Fashion", "Beauty", "Books", "Fitness", "Automotive", "General"];
const EXTERNAL_STORES = ["Amazon", "Daraz", "Shopify Store", "Instagram / TikTok Shop", "Local Store", "Other"];
const QUICK_TAGS = ["#review", "#unboxing", "#recommended", "#tech", "#lifestyle", "#reel"];

const ASPECTS: { key: AspectKey; label: string; cls: string }[] = [
  { key: "square", label: "1:1", cls: "aspect-square" },
  { key: "portrait", label: "4:5", cls: "aspect-[4/5]" },
  { key: "wide", label: "16:9", cls: "aspect-video" },
  { key: "original", label: "Original", cls: "max-h-[460px]" },
];

const FILTERS: { key: string; label: string; style: string }[] = [
  { key: "normal", label: "Normal", style: "" },
  { key: "vivid", label: "Vivid", style: "contrast-110 saturate-125" },
  { key: "warm", label: "Warm", style: "sepia-[.25] saturate-125 brightness-105" },
  { key: "cool", label: "Mood", style: "contrast-110 saturate-75 brightness-95" },
  { key: "bw", label: "B&W", style: "grayscale contrast-115" },
  { key: "fade", label: "Fade", style: "contrast-90 brightness-105 saturate-90" },
];

const inputCls = "mt-1.5 block w-full rounded-md border border-transparent bg-bg px-3.5 py-2.5 text-sm text-text transition-colors placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary motion-reduce:transition-none";

/**
 * Split-screen Social Media Creator Studio (Instagram Web + TikTok Studio + ApexFans aesthetic):
 * - Top bar: Back · Photo / Reel / Review mode switcher · Publish CTA
 * - Left 58%: Dark editorial drag-and-drop Media Stage with live preview, aspect ratios & photo filters
 * - Right 42%: Clean white composer panel with author header, caption, quick tags, location & review fields
 */
export function CreatePostComposer({
  products,
  handle,
  displayName = "You",
  avatarUrl = null,
  canCreateProduct = false,
  initialMode = "PHOTO",
  captchaSiteKey = null,
}: {
  products: ProductOption[];
  handle?: string;
  displayName?: string;
  avatarUrl?: string | null;
  canCreateProduct?: boolean;
  initialMode?: StudioMode;
  /** Cloudflare Turnstile site key when the bot check is on (server/turnstile.ts). */
  captchaSiteKey?: string | null;
}) {
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<StudioMode>(initialMode);
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [aspect, setAspect] = useState<AspectKey>(initialMode === "REEL" ? "portrait" : "square");
  const [filterKey, setFilterKey] = useState("normal");
  const [dragging, setDragging] = useState(false);

  const [reviewSource, setReviewSource] = useState<"catalog" | "external">(products.length > 0 ? "catalog" : "external");
  const [externalItemName, setExternalItemName] = useState("");
  const [externalStoreName, setExternalStoreName] = useState("Amazon");
  const [productMode, setProductMode] = useState<"existing" | "new">(products.length > 0 || !canCreateProduct ? "existing" : "new");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [productName, setProductName] = useState("");
  const [brandName, setBrandName] = useState("");
  const [categoryName, setCategoryName] = useState("Electronics");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Set when a post was accepted but waits for a moderator (new or low-trust accounts). */
  const [pendingNotice, setPendingNotice] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    };
  }, [mediaPreview]);

  function acceptFile(f: File | undefined) {
    setError(null);
    if (!f) return;
    const isVideo = f.type.startsWith("video/");
    const isImage = f.type.startsWith("image/");
    if (mode === "PHOTO" && !isImage) {
      setError("Please choose a JPEG, PNG, or WebP photo.");
      return;
    }
    if (mode === "REEL" && !isVideo) {
      setError("Please choose an MP4 or MOV video for your reel.");
      return;
    }
    if (!isImage && !isVideo) {
      setError("Unsupported file format. Choose an image (JPEG/PNG/WebP) or video (MP4/MOV).");
      return;
    }
    const maxBytes = (isVideo ? MAX_VIDEO_MB : MAX_PHOTO_MB) * 1024 * 1024;
    if (f.size > maxBytes) {
      setError(`File is too large. Max ${isVideo ? `${MAX_VIDEO_MB} MB for videos` : `${MAX_PHOTO_MB} MB for photos`}.`);
      return;
    }
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(f);
    setMediaPreview(URL.createObjectURL(f));
  }

  function clearMedia() {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(null);
    setMediaPreview(null);
    setFilterKey("normal");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function switchMode(next: StudioMode) {
    setMode(next);
    setAspect(next === "REEL" ? "portrait" : "square");
    setError(null);
    clearMedia();
  }

  function appendTag(tag: string) {
    setCaption((prev) => {
      if (prev.includes(tag)) return prev;
      return prev.trim() ? `${prev.trim()} ${tag}` : `${tag} `;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (mode === "PHOTO" || mode === "REEL") {
      if (!mediaFile) {
        setError(mode === "REEL" ? "Select or drag a video for your reel." : "Select or drag a photo to share.");
        return;
      }
      setBusy(true);
      try {
        const finalCaption = location.trim()
          ? (caption.trim() ? `${caption.trim()}\nLocation: ${location.trim()}` : `Location: ${location.trim()}`)
          : caption.trim();
        const fd = new FormData();
        fd.append("mode", mode);
        fd.append("caption", finalCaption);
        fd.append("media", mediaFile);
        if (captchaToken) fd.append("captchaToken", captchaToken);
        const res = await fetch("/api/posts", { method: "POST", body: fd });
        setCaptchaReset((n) => n + 1);
        const data = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
        if (!res.ok) {
          setError(data.error?.message ?? "Could not share post. Please try again.");
          setBusy(false);
          return;
        }
        if (data.status === "PENDING") {
          setPendingNotice(true);
          setBusy(false);
          return;
        }
        const dest = handle ? (mode === "REEL" ? `/u/${handle}?tab=reels` : `/u/${handle}`) : "/";
        router.push(dest);
        router.refresh();
      } catch {
        setError("Network error while uploading. Please try again.");
        setBusy(false);
      }
      return;
    }

    if (reviewSource === "external") {
      if (externalItemName.trim().length < 2) {
        setError("Enter the name of the item you purchased (at least 2 characters).");
        return;
      }
      if (title.trim().length < 3) {
        setError("Enter a short headline (at least 3 characters).");
        return;
      }
      if (body.trim().length < 10) {
        setError("Write a brief review (at least 10 characters).");
        return;
      }
      setBusy(true);
      try {
        const fd = new FormData();
        fd.append("mode", "EXTERNAL_REVIEW");
        fd.append("itemName", externalItemName.trim());
        fd.append("storeName", externalStoreName);
        fd.append("rating", String(rating));
        fd.append("title", title.trim());
        fd.append("body", body.trim());
        if (mediaFile) fd.append("media", mediaFile);
        if (captchaToken) fd.append("captchaToken", captchaToken);
        const res = await fetch("/api/posts", { method: "POST", body: fd });
        setCaptchaReset((n) => n + 1);
        const data = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
        if (!res.ok) {
          setError(data.error?.message ?? "Could not publish review. Please try again.");
          setBusy(false);
          return;
        }
        if (data.status === "PENDING") {
          setPendingNotice(true);
          setBusy(false);
          return;
        }
        router.push(handle ? `/u/${handle}` : "/");
        router.refresh();
      } catch {
        setError("Network error while publishing. Please try again.");
        setBusy(false);
      }
      return;
    }

    if (!canCreateProduct && products.length === 0) {
      setError("No catalog products are available yet. Switch to 'External Purchase' to review anything you bought elsewhere.");
      return;
    }
    if (productMode === "new" && canCreateProduct && productName.trim().length < 2) {
      setError("Enter a product name (at least 2 characters).");
      return;
    }
    if (title.trim().length < 3) {
      setError("Enter a short headline (at least 3 characters).");
      return;
    }
    if (body.trim().length < 10) {
      setError("Write a brief review (at least 10 characters).");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("mode", "REVIEW");
      if (productMode === "existing") {
        fd.append("productId", productId);
      } else {
        fd.append("productName", productName.trim());
        if (brandName.trim()) fd.append("brandName", brandName.trim());
        fd.append("categoryName", categoryName);
      }
      fd.append("rating", String(rating));
      fd.append("title", title.trim());
      fd.append("body", body.trim());
      if (mediaFile) fd.append("media", mediaFile);
      const res = await fetch("/api/posts", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message ?? "Could not publish review. Please try again.");
        setBusy(false);
        return;
      }
      router.push(handle ? `/u/${handle}?tab=reviews` : "/");
      router.refresh();
    } catch {
      setError("Network error while publishing. Please try again.");
      setBusy(false);
    }
  }

  const acceptAttr =
    mode === "PHOTO"
      ? "image/jpeg,image/png,image/webp"
      : mode === "REEL"
        ? "video/mp4,video/quicktime"
        : "image/jpeg,image/png,image/webp,video/mp4,video/quicktime";

  const isPreviewVideo = !!mediaFile?.type.startsWith("video/");
  const activeAspect = ASPECTS.find((a) => a.key === aspect) ?? ASPECTS[0]!;
  const activeFilter = FILTERS.find((f) => f.key === filterKey) ?? FILTERS[0]!;

  return (
    <form onSubmit={onSubmit} noValidate className="overflow-hidden rounded-lg bg-surface shadow-sm">
      {/* Studio Top Bar (Instagram Web Create Modal style) */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
          <span className="hidden sm:inline">Back</span>
        </Link>

        <div role="tablist" aria-label="Create mode" className="inline-flex rounded-full border border-border bg-bg-subtle p-1">
          {(
            [
              { id: "PHOTO", label: "Photo", icon: ImagePlus },
              { id: "REEL", label: "Reel", icon: Film },
              { id: "REVIEW", label: "Review", icon: Star },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => switchMode(id)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                mode === id ? "bg-surface text-text shadow-xs" : "text-text-muted hover:text-text"
              }`}
            >
              <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {busy ? "Publishing…" : mode === "PHOTO" ? "Share" : mode === "REEL" ? "Post Reel" : "Publish"}
        </button>
      </header>

      {/* Split-Screen Studio Body (matching Sign-In Split-Screen Editorial Theme) */}
      <div className="grid lg:grid-cols-12">
        {/* Left Panel (58%): Moody Editorial Media Stage */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            acceptFile(e.dataTransfer.files?.[0]);
          }}
          className={`relative flex min-h-[340px] flex-col justify-between border-b border-border bg-black p-5 text-white transition-colors lg:col-span-7 lg:min-h-[540px] lg:border-b-0 lg:border-e ${
            dragging ? "ring-2 ring-inset ring-primary" : ""
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptAttr}
            onChange={(e) => acceptFile(e.target.files?.[0])}
            className="sr-only"
          />

          {mediaPreview ? (
            <>
              {/* Top Overlay Controls: Replace / Remove */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/15 px-3 py-1 text-[11px] font-medium text-on-primary backdrop-blur-xs">
                  {isPreviewVideo ? <Film className="h-3.5 w-3.5" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  {mediaFile ? `${(mediaFile.size / (1024 * 1024)).toFixed(1)} MB · auto-optimized` : "Ready"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full bg-surface/15 px-3 py-1 text-[11px] font-semibold text-on-primary transition-colors hover:bg-surface/25"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={clearMedia}
                    aria-label="Remove media"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface/15 text-on-primary transition-colors hover:bg-danger"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Center Visual Preview */}
              <div className="my-4 flex flex-1 items-center justify-center">
                <div className={`w-full max-w-[440px] overflow-hidden rounded-xl bg-bg-inverse/80 shadow-lg ${activeAspect.cls}`}>
                  {isPreviewVideo ? (
                    <video src={mediaPreview} controls playsInline className="h-full w-full object-contain" />
                  ) : (
                    <img
                      src={mediaPreview}
                      alt="Post preview"
                      className={`h-full w-full object-cover transition-all ${activeFilter.style}`}
                    />
                  )}
                </div>
              </div>

              {/* Bottom Studio Controls: Aspect Ratio & Photo Filters */}
              <div className="space-y-2.5 border-t border-on-primary/15 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-primary/75">
                    <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
                    Frame
                  </span>
                  <div className="flex items-center gap-1">
                    {ASPECTS.map((a) => (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => setAspect(a.key)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          aspect === a.key ? "bg-surface text-text" : "bg-surface/15 text-on-primary/80 hover:bg-surface/25"
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isPreviewVideo && (
                  <div className="apx-strip flex items-center gap-1.5 overflow-x-auto">
                    <Sparkles aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-on-primary/70" />
                    {FILTERS.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setFilterKey(f.key)}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          filterKey === f.key ? "bg-primary text-on-primary" : "bg-surface/10 text-on-primary/80 hover:bg-surface/20"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-surface/10 text-on-primary ring-1 ring-on-primary/15">
                {mode === "REEL" ? (
                  <Film aria-hidden="true" className="h-7 w-7" strokeWidth={1.6} />
                ) : (
                  <Upload aria-hidden="true" className="h-7 w-7" strokeWidth={1.6} />
                )}
              </div>
              <h1 className="mt-5 text-lg font-bold tracking-tight text-on-primary">
                {mode === "PHOTO"
                  ? "Drag photos here"
                  : mode === "REEL"
                    ? "Drag a short video reel here"
                    : "Add a photo or video (optional)"}
              </h1>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-on-primary/70">
                {mode === "PHOTO"
                  ? "JPEG, PNG, or WebP up to 10 MB · automatically optimized for crisp quality & fast load."
                  : mode === "REEL"
                    ? "MP4 or MOV up to 30 sec (50 MB) · compressed automatically for smooth mobile playback."
                    : "Attach real product media to make your review stand out."}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
              >
                <ImagePlus aria-hidden="true" className="h-4 w-4" />
                <span>Select from device</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Panel (42%): Clean Social Post Details & Options */}
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
          <div className="space-y-5">
            {/* Author Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Avatar name={displayName} src={avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-text">{handle ? `@${handle}` : displayName}</p>
                  <p className="flex items-center gap-1 text-[11px] text-text-muted">
                    <Globe aria-hidden="true" className="h-3 w-3" />
                    <span>Public · {mode === "PHOTO" ? "Photo post" : mode === "REEL" ? "Video reel" : "Product review"}</span>
                  </p>
                </div>
              </div>
            </div>

            <TurnstileWidget siteKey={captchaSiteKey} onToken={setCaptchaToken} resetKey={captchaReset} />

            {pendingNotice && (
              <div role="status" className="rounded-lg bg-success-bg px-3.5 py-3 text-xs font-medium text-success">
                <p>Thanks! Your post was sent for a quick check by our team. It appears on your profile as soon as it is approved, and you get a notification.</p>
                <a href={handle ? `/u/${handle}` : "/"} className="mt-1.5 inline-block font-semibold underline">Go to my profile</a>
              </div>
            )}

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
                <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </p>
            )}

            {mode !== "REVIEW" ? (
              <>
                {/* Caption Composer */}
                <div>
                  <label htmlFor="cp-caption" className="block text-xs font-semibold text-text-muted">Caption</label>
                  <textarea
                    id="cp-caption"
                    rows={5}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder={mode === "REEL" ? "Write a catchy caption for your reel…" : "Write a caption…"}
                    maxLength={2200}
                    className={inputCls}
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Hash aria-hidden="true" className="h-3 w-3" />
                      Tap tags below to add
                    </span>
                    <span className="tabular-nums">{caption.length} / 2,200</span>
                  </div>

                  {/* Quick Hashtag Chips */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {QUICK_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => appendTag(tag)}
                        className="rounded-full border border-border bg-bg-subtle px-2.5 py-1 text-[11px] font-medium text-text-muted transition-colors hover:border-primary hover:text-link"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Location Option (Instagram style) */}
                <div className="border-t border-border pt-4">
                  <label htmlFor="cp-loc" className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Add location (optional)</span>
                  </label>
                  <input
                    id="cp-loc"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Lahore, Pakistan"
                    maxLength={80}
                    className={inputCls}
                  />
                </div>
              </>
            ) : (
              /* Product Review Fields: Catalog Product OR External Purchase (Amazon, Daraz, Local Store, etc.) */
              <div className="space-y-4">
                <div className="grid grid-cols-2 rounded-lg border border-border bg-bg-subtle p-1">
                  <button
                    type="button"
                    onClick={() => setReviewSource("catalog")}
                    className={`h-8 rounded-md text-xs font-semibold transition-colors ${
                      reviewSource === "catalog" ? "bg-surface text-text shadow-xs" : "text-text-muted hover:text-text"
                    }`}
                  >
                    Catalog Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewSource("external")}
                    className={`h-8 rounded-md text-xs font-semibold transition-colors ${
                      reviewSource === "external" ? "bg-surface text-text shadow-xs" : "text-text-muted hover:text-text"
                    }`}
                  >
                    External Purchase
                  </button>
                </div>

                {reviewSource === "external" ? (
                  <div className="space-y-2.5 rounded-xl border border-border bg-bg-subtle/40 p-3.5">
                    <p className="text-xs font-semibold text-text">Bought somewhere else?</p>
                    <p className="text-[11px] text-text-muted">Review any product you purchased on Amazon, Daraz, Shopify, or a local store.</p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <input
                          value={externalItemName}
                          onChange={(e) => setExternalItemName(e.target.value)}
                          placeholder="Product / item name (e.g. AirPods Pro 2)"
                          maxLength={120}
                          className={inputCls}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="cp-store" className="block text-[11px] font-semibold text-text-muted">Purchased from</label>
                        <select
                          id="cp-store"
                          value={externalStoreName}
                          onChange={(e) => setExternalStoreName(e.target.value)}
                          className={inputCls}
                        >
                          {EXTERNAL_STORES.map((st) => <option key={st} value={st}>{st}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 rounded-xl border border-border bg-bg-subtle/40 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text">Catalog product</span>
                      {canCreateProduct && products.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setProductMode((m) => (m === "existing" ? "new" : "existing"))}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-link hover:underline"
                        >
                          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                          {productMode === "existing" ? "Add new product" : "Choose existing"}
                        </button>
                      )}
                    </div>

                    {products.length === 0 && !canCreateProduct ? (
                      <p className="rounded-lg bg-surface px-3 py-2.5 text-xs text-text-muted">
                        No catalog products listed yet. Switch to <strong>External Purchase</strong> above to review anything you bought elsewhere.
                      </p>
                    ) : productMode === "existing" && products.length > 0 ? (
                      <select id="cp-product" value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}{p.brandName ? ` (${p.brandName})` : ""} · {p.category.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Product name" maxLength={120} className={inputCls} />
                        </div>
                        <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Brand (optional)" maxLength={80} className={inputCls} />
                        <select value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className={inputCls}>
                          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {/* Star Rating */}
                <div>
                  <span className="block text-xs font-semibold text-text-muted">Your rating</span>
                  <div className="mt-1.5 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        aria-label={`Rate ${n} out of 5`}
                        aria-pressed={rating === n}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-bg-subtle transition-colors hover:bg-primary-subtle"
                      >
                        <Star aria-hidden="true" className={`h-4 w-4 ${n <= rating ? "fill-current text-star" : "text-text-muted"}`} />
                      </button>
                    ))}
                    <span className="ms-2 text-xs font-bold tabular-nums text-text">{rating}.0 / 5</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="cp-title" className="block text-xs font-semibold text-text-muted">Headline</label>
                  <input id="cp-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sum up your experience" maxLength={140} className={inputCls} />
                </div>

                <div>
                  <label htmlFor="cp-body" className="block text-xs font-semibold text-text-muted">Review details</label>
                  <textarea id="cp-body" rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What did you like or dislike?" maxLength={10000} className={inputCls} />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Publish CTA (convenient on mobile & desktop) */}
          <div className="mt-6 border-t border-border pt-4">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {busy ? "Uploading & optimizing…" : mode === "PHOTO" ? "Share Photo" : mode === "REEL" ? "Share Reel" : "Publish Review"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
