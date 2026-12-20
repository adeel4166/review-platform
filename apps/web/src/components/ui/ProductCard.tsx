import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { t as enT } from "@/i18n/en";
import type { T } from "@/i18n/format";
import { Stars } from "../Stars";
import { SafeImage } from "./SafeImage";
import { StoreBadge } from "./StoreBadge";
import { VerdictDial } from "./VerdictDial";

export interface ProductImageData { url: string; width: number; height: number; alt: string }
export interface ProductCardData {
  id: string; slug: string; name: string; brandName: string | null;
  category: { name: string };
  ratingAverage: unknown; ratingCount: number; reviewCount: number;
  verifiedRatingAverage?: unknown; verifiedRatingCount?: number;
  primaryImage?: ProductImageData | null;
  /** Optional extra photos; the second one is revealed on hover (storefront "image swap"). */
  gallery?: ProductImageData[];
  priceLabel?: string | null;
  /** Store the buy link goes to (Amazon, eBay, Walmart). */
  store?: string | null;
  /** Amazon's rating from the import; never mixed with reviews written here. */
  amazon?: { rating: number; count: number } | null;
  /** Buyer score out of 10, shown as a ring on the photo. */
  verdictScore?: number | null;
}

/** Fixed-aspect box, so no layout shift. Letter fallback only when there is no published image. */
export function ProductThumb({ name, image, priority = false, sizes = "(min-width:1280px) 22vw, (min-width:768px) 30vw, 50vw", className = "", transitionName }: {
  name: string; image?: ProductImageData | null; priority?: boolean; sizes?: string; className?: string; transitionName?: string;
}) {
  const style = transitionName ? { viewTransitionName: transitionName } : undefined;
  const letter = (
    <div aria-hidden="true" style={image ? undefined : style} className={image ? "absolute inset-0 flex items-center justify-center bg-primary-subtle text-4xl font-bold text-on-primary-subtle" : `flex aspect-square w-full items-center justify-center rounded-md bg-primary-subtle text-4xl font-bold text-on-primary-subtle ${className}`}>
      {name.trim().slice(0, 1).toUpperCase() || "?"}
    </div>
  );
  if (image) {
    return (
      <div className={`relative aspect-square w-full overflow-hidden rounded-md bg-surface ${className}`} style={style}>
        <SafeImage src={image.url} alt={image.alt || name} fill sizes={sizes} priority={priority} unoptimized={image.url.endsWith(".svg")} className="object-cover" fallback={letter} />
      </div>
    );
  }
  return letter;
}

/**
 * Storefront product tile (Shopify collection grid pattern): edge-to-edge square image with hover zoom / second-image swap,
 * badges on the image, then vendor, title, rating and price. The whole tile is one link (stretched link on the title);
 * `extra` (the compare toggle) floats over the image corner above the link layer.
 * Shared with client code (ProductThumb), so it cannot read the request language itself: server parents pass `t={await getT()}`;
 * without it the text is English.
 */
export function ProductCard({ product: p, extra, priority = false, rank, t = enT }: { product: ProductCardData; extra?: ReactNode; priority?: boolean; rank?: number; t?: T }) {
  const avg = Number(p.ratingAverage);
  const vAvg = Number(p.verifiedRatingAverage);
  const showVerified = (p.verifiedRatingCount ?? 0) > 0 && Number.isFinite(vAvg);
  const second = p.gallery?.find((g) => g.url !== p.primaryImage?.url) ?? null;
  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-lg bg-surface shadow-sm transition-shadow duration-base hover:shadow-md" data-testid="product-card">
      <div className="relative aspect-square w-full overflow-hidden bg-surface" style={{ viewTransitionName: `product-img-${p.id}` }}>
        {p.primaryImage ? (
          <>
            <SafeImage src={p.primaryImage.url} alt={p.primaryImage.alt || p.name} fill priority={priority}
              sizes="(min-width:1280px) 22vw, (min-width:768px) 30vw, 50vw" unoptimized={p.primaryImage.url.endsWith(".svg")}
              className={`object-cover transition-[transform,opacity] duration-500 ease-standard group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${second ? "group-hover:opacity-0" : ""}`}
              fallback={<div aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-primary-subtle text-4xl font-bold text-on-primary-subtle">{p.name.trim().slice(0, 1).toUpperCase() || "?"}</div>} />
            {second && (
              <SafeImage src={second.url} alt="" fallback={null} fill sizes="(min-width:1280px) 22vw, (min-width:768px) 30vw, 50vw" unoptimized={second.url.endsWith(".svg")}
                className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 motion-reduce:transition-none" />
            )}
          </>
        ) : (
          <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-primary-subtle text-5xl font-extrabold text-on-primary-subtle/70">
            {p.name.trim().slice(0, 1).toUpperCase() || "?"}
          </div>
        )}
        <div className="pointer-events-none absolute start-2.5 top-2.5 z-10 flex flex-col items-start gap-1.5">
          {rank !== undefined && <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold tabular-nums text-on-primary shadow-glow"><span className="sr-only">{t("home.trending.rank")} </span>#{rank}</span>}
          {p.store && <StoreBadge store={p.store} />}
          {showVerified && (
            <span className="liquid liquid-dark inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-bold" data-testid="verified-rating">
              <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />{t("product.verifiedRating.short", { rating: vAvg.toFixed(1) })}
            </span>
          )}
        </div>
        {p.verdictScore != null && <VerdictDial score={p.verdictScore} label={`${p.verdictScore}/10`} className="absolute bottom-2 end-2 z-10 h-11 w-11 text-[0.8rem]" />}
      </div>

      {extra && <div className="absolute end-2.5 top-2.5 z-20">{extra}</div>}

      <div className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
        <p className="truncate text-[0.7rem] font-bold uppercase tracking-[0.08em] text-text-muted">{p.brandName || p.category.name}</p>
        <h3 className="mt-1 line-clamp-2 text-[0.95rem] font-semibold leading-snug text-text sm:text-base" title={p.name}>
          <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0 after:z-[5] after:content-[''] group-hover:text-link focus-visible:outline-hidden">{p.name}</Link>
        </h3>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs sm:text-sm">
          {p.ratingCount > 0 ? (
            <><Stars value={avg} className="text-[0.8rem]" /><span aria-hidden="true" className="font-semibold tabular-nums text-text">{avg.toFixed(1)}</span><span className="text-text-muted">({p.reviewCount})</span></>
          ) : p.amazon ? (
            <><Stars value={p.amazon.rating} className="text-[0.8rem]" /><span className="font-semibold tabular-nums text-text">{p.amazon.rating.toFixed(1)}</span><span className="text-text-muted">{t("product.onAmazon", { count: p.amazon.count.toLocaleString("en-US") })}</span></>
          ) : <span className="text-text-muted">{t("product.beFirst")}</span>}
        </p>
        <p className="mt-auto pt-2 text-base font-bold tabular-nums text-text">
          {p.priceLabel || <span className="text-xs font-semibold text-text-muted">{t("product.priceAtStore")}</span>}
        </p>
      </div>
    </div>
  );
}
