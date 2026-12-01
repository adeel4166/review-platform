"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { SafeImage } from "./ui/SafeImage";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/format";
import { ProductThumb, type ProductImageData } from "./ui/ProductCard";

const GalleryLightbox = dynamic(() => import("./GalleryLightbox"), { ssr: false });

const nav = "inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface/95 text-text shadow-sm backdrop-blur transition-colors hover:text-link";
const alt = (t: T, img: ProductImageData, name: string, n: number) => img.alt || t("product.imageAlt", { name, n });

/** Gallery: main stage (first image `priority`, fixed aspect → no CLS), thumbs, prev/next, counter, and a full-screen lightbox. No autoplay. */
export function ProductGallery({ name, images, transitionName }: { name: string; images: ProductImageData[]; transitionName?: string }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const total = images.length;
  if (total === 0) {
    return (
      <div role="region" aria-roledescription="gallery" aria-label={t("product.gallery.label", { name })}>
        <ProductThumb name={name} transitionName={transitionName} className="w-full" />
        <p className="mt-2 text-sm text-text-muted">{t("product.noImage")}</p>
      </div>
    );
  }
  const go = (d: number) => { setI((x) => (x + d + total) % total); setZoom(1); };
  const cur = images[i]!;
  return (
    <div role="region" aria-roledescription="gallery" aria-label={t("product.gallery.label", { name })}>
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-surface shadow-sm" style={transitionName ? { viewTransitionName: transitionName } : undefined}>
        <SafeImage fallback={<div aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-bg-subtle text-3xl font-semibold text-text-muted">{name.trim().slice(0, 1).toUpperCase() || "?"}</div>} key={cur.url} src={cur.url} alt={alt(t, cur, name, i + 1)} fill priority={i === 0} sizes="(min-width:1024px) 58vw, 100vw" unoptimized={cur.url.endsWith(".svg")} className="object-contain motion-safe:animate-in motion-safe:fade-in" />
        {total > 1 && <span className="absolute bottom-3 start-3 rounded-full bg-surface/95 px-3 py-1 text-xs font-bold tabular-nums shadow-sm" aria-live="polite">{t("product.gallery.counter", { n: i + 1, total })}</span>}
        <button type="button" ref={trigger} className={`${nav} absolute end-2 top-2`} aria-haspopup="dialog" aria-label={t("product.gallery.open", { n: i + 1 })} onClick={() => setOpen(true)}><Maximize2 aria-hidden="true" className="h-5 w-5" /></button>
        {open && <GalleryLightbox name={name} img={cur} i={i} total={total} zoom={zoom} setZoom={setZoom} go={go} onClose={() => { setOpen(false); setZoom(1); trigger.current?.focus(); }} />}
        {total > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t("product.gallery.prev")} className={`${nav} absolute start-2 top-1/2 -translate-y-1/2`}><ChevronLeft aria-hidden="true" className="h-5 w-5 rtl:-scale-x-100" /></button>
            <button type="button" onClick={() => go(1)} aria-label={t("product.gallery.next")} className={`${nav} absolute end-2 top-1/2 -translate-y-1/2`}><ChevronRight aria-hidden="true" className="h-5 w-5 rtl:-scale-x-100" /></button>
          </>
        )}
      </div>
      {total > 1 && (
        <ul className="apx-strip mt-3 flex snap-x gap-2 overflow-x-auto">
          {images.map((img, n) => (
            <li key={img.url} className="shrink-0 snap-start">
              <button type="button" onClick={() => { setI(n); setZoom(1); }} aria-current={n === i ? "true" : undefined} aria-label={t("product.gallery.show", { n: n + 1, total, alt: alt(t, img, name, n + 1) })}
                className={`relative block h-16 w-16 overflow-hidden rounded-md bg-bg ${n === i ? "ring-2 ring-primary" : "opacity-80 hover:opacity-100"}`}>
                <SafeImage fallback={<div aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-bg-subtle text-3xl font-semibold text-text-muted">{name.trim().slice(0, 1).toUpperCase() || "?"}</div>} src={img.url} alt="" fill sizes="64px" unoptimized={img.url.endsWith(".svg")} className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
