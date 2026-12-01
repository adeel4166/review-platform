import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getProduct } from "@/server/products";
import { listPublishedReviews } from "@/server/reviews";
import { getImageResolver } from "@/server/storage";
import { HttpError } from "@/server/http";
import { absoluteUrl } from "@/server/seo";
import { Stars } from "@/components/Stars";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: true } };

/**
 * Read-only review widget a business embeds on its own site (<iframe src="/embed/products/<slug>">). The only framable path
 * (security-headers.ts isEmbedPath); no forms, no sign-in, nothing personal: public reviews exactly as on the product page.
 */
export default async function EmbedProductReviews({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const product = await getProduct(db, (await params).slug, getImageResolver()).catch((e) => { if (e instanceof HttpError && e.status === 404) return null; throw e; });
  if (!product) notFound();
  const reviews = await listPublishedReviews(db, product.id, 1, 3);
  const avg = Number(product.ratingAverage);
  const url = absoluteUrl(`/products/${product.slug}`);
  return (
    <main className="bg-surface p-4 text-text">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{product.name}</p>
          {product.ratingCount > 0 ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm">
              <Stars value={avg} /> <span className="font-semibold tabular-nums">{avg.toFixed(1)}</span>
              <span className="text-text-muted">· {t(product.ratingCount === 1 ? "pages.embed.moderatedOne" : "pages.embed.moderatedMany", { count: product.ratingCount })}</span>
            </p>
          ) : <p className="mt-1 text-sm text-text-muted">{t("pages.embed.noReviews")}</p>}
          {reviews.verified.of > 0 && <p className="mt-0.5 text-xs text-text-muted">{t("product.verifiedShare", { count: reviews.verified.count, of: reviews.verified.of })}</p>}
        </div>
        <a href={`${url}/review`} target="_blank" rel="noopener" className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary">{t("product.writeReview")}</a>
      </div>
      <ul className="mt-3 space-y-2">
        {reviews.items.map((r) => (
          <li key={r.id} className="rounded-lg bg-bg p-3">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <Stars value={r.rating} />
              <span className="font-semibold text-text">{r.author.displayName}</span>
              {r.verifiedPurchaseAt && <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-semibold text-on-primary-subtle">{t("review.verifiedPurchase")}</span>}
              {r.invited && <span className="rounded-full bg-bg-subtle px-2 py-0.5">{t("pages.embed.invited")}</span>}
              {r.incentive && r.incentive !== "NONE" && <span className="rounded-full bg-warning-bg px-2 py-0.5 font-semibold text-warning">{t("pages.embed.incentive")}</span>}
            </div>
            <p className="mt-1 text-sm font-semibold">{r.title}</p>
            <p className="mt-0.5 line-clamp-3 text-sm text-text-muted">{r.body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-xs text-text-muted">
        <a href={url} target="_blank" rel="noopener" className="font-semibold text-link hover:underline">{t("pages.embed.readAll", { app: t("app.name") })}</a> · {t("pages.embed.independent")}
      </p>
    </main>
  );
}
