import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { absoluteUrl } from "@/server/seo";
import { sellerWidgetData } from "@/server/seller-widget";
import { Stars } from "@/components/Stars";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: true } };

/**
 * Store widget a business embeds (<iframe src="/embed/sellers/<slug>?style=badge|carousel">). Framable like every /embed/ path;
 * read-only, nothing personal, the latest reviews in order (no cherry-picking by rating).
 */
export default async function EmbedSeller({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ style?: string }> }) {
  const t = await getT();
  const style = (await searchParams).style === "carousel" ? "carousel" : "badge";
  const d = await sellerWidgetData(db, (await params).slug);
  if (!d) notFound();
  const url = absoluteUrl(`/sellers/${d.seller.slug}`);

  const summary = (
    <div className="flex items-center gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">{d.seller.name}{d.seller.verified && <span className="ms-1 text-link" aria-label={t("sg.w.verified")}>✔</span>}</p>
        {d.rating !== null ? (
          <p className="mt-0.5 flex items-center gap-1.5 text-sm">
            <Stars value={d.rating} /> <span className="font-semibold tabular-nums">{d.rating.toFixed(1)}</span>
            <span className="text-text-muted">· {t(d.ratingCount === 1 ? "pages.embed.moderatedOne" : "pages.embed.moderatedMany", { count: d.ratingCount })}</span>
          </p>
        ) : <p className="mt-0.5 text-sm text-text-muted">{t("pages.embed.noReviews")}</p>}
      </div>
      <a href={url} target="_blank" rel="noopener" className="ms-auto shrink-0 text-xs font-semibold text-link hover:underline">{t("pages.embed.readAll", { app: t("app.name") })}</a>
    </div>
  );

  if (style === "badge") return <main className="bg-surface p-3 text-text">{summary}</main>;

  return (
    <main className="bg-surface p-4 text-text">
      {summary}
      <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-2">
        {d.reviews.map((r) => (
          <li key={r.id} className="w-64 shrink-0 snap-start rounded-lg bg-bg p-3">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <Stars value={r.rating} />
              {r.verifiedPurchaseAt && <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-semibold text-on-primary-subtle">{t("review.verifiedPurchase")}</span>}
              {r.invited && <span className="rounded-full bg-bg-subtle px-2 py-0.5">{t("pages.embed.invited")}</span>}
            </div>
            <p className="mt-1 line-clamp-1 text-sm font-semibold">{r.title}</p>
            <p className="mt-0.5 line-clamp-3 text-xs text-text-muted">{r.body}</p>
            <p className="mt-1 truncate text-[11px] text-text-muted">{r.author.displayName} · {r.product.name}</p>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-center text-[11px] text-text-muted">{t("pages.embed.independent")}</p>
    </main>
  );
}
