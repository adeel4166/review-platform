import Link from "next/link";
import { BadgeCheck, ChevronDown, ExternalLink, PenLine, ShieldCheck, ShoppingBag, Store } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { auth } from "@/server/auth";
import { getProduct } from "@/server/products";
import { listPublishedReviews } from "@/server/reviews";
import { listQuestions } from "@/server/product-qa";
import { BuyBar } from "@/components/ui/BuyBar";
import { VerdictDial } from "@/components/ui/VerdictDial";
import { ProductQA } from "@/components/ProductQA";
import { getStorage } from "@/server/storage";
import { HttpError } from "@/server/http";
import type { OwnReply } from "@/components/seller/SellerReplyBox";
import { Pagination } from "@/components/Pagination";
import { ReviewCard } from "@/components/ReviewCard";
import type { OwnReviewInfo } from "@/components/OwnReviewActions";
import { OwnReviewActions, SellerReplyBox } from "@/components/OwnerToolsLazy";
import { VerifiedFilter } from "@/components/VerifiedFilter";
import { ReviewListControls, parseReviewListState, reviewListHref } from "@/components/ReviewListControls";
import { PROOF_CONSENT_VERSION } from "@rp/core";
import { Stars } from "@/components/Stars";
import { RatingHistogram, parseHistogram } from "@/components/ui/RatingHistogram";
import { AiSummaryCard } from "@/components/AiSummaryCard";
import { BuyerVerdictCard } from "@/components/BuyerVerdictCard";
import { ProductChartsLazy } from "@/components/ProductChartsLazy";
import { ProductGallery } from "@/components/ProductGallery";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { hasAffiliateTag, isAmazonLink, publicPrice } from "@/server/pricing";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { absoluteUrl, excerpt, jsonLd } from "@/server/seo";
import { headers } from "next/headers";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 10;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; verified?: string; sort?: string; stars?: string; media?: string }> };

async function load(slug: string) {
  try { return await getProduct(db, slug, getImageResolver()); } catch (e) { if (e instanceof HttpError && e.status === 404) return null; throw e; }
}

/** Reply UI context for the signed-in user: only members of the product's verified seller (and not the review authors) see it. */
async function loadReplyContext(productId: string, userId: string, reviewIds: string[]) {
  const p = await db.product.findUnique({ where: { id: productId }, select: { sellerId: true, seller: { select: { name: true, status: true } } } });
  if (!p?.sellerId || !p.seller || p.seller.status !== "VERIFIED") return null;
  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId: p.sellerId, userId } }, select: { role: true } });
  if (!member) return null;
  const rows = await db.sellerReply.findMany({
    where: { sellerId: p.sellerId, reviewId: { in: reviewIds }, status: { not: "DELETED" } },
    select: { id: true, reviewId: true, status: true, body: true },
  });
  return { sellerName: p.seller.name, replies: new Map<string, OwnReply>(rows.map((r) => [r.reviewId, { id: r.id, status: r.status as OwnReply["status"], body: r.body }])) };
}

/** The viewer's own reviews among `ids` with their version and proofs, for the edit / proof-of-purchase block. */
async function loadOwn(userId: string, ids: string[]): Promise<Map<string, OwnReviewInfo>> {
  if (ids.length === 0) return new Map();
  const [mine, proofs] = await Promise.all([
    db.review.findMany({ where: { id: { in: ids }, authorId: userId }, select: { id: true, currentVersion: true, verifiedPurchaseAt: true } }),
    db.purchaseProof.findMany({ where: { reviewId: { in: ids }, review: { authorId: userId } }, orderBy: { createdAt: "desc" }, select: { id: true, reviewId: true, status: true, method: true, decisionReasonCode: true } }),
  ]);
  return new Map(mine.map((m) => [m.id, {
    version: m.currentVersion, verified: !!m.verifiedPurchaseAt, consentVersion: PROOF_CONSENT_VERSION,
    proofs: proofs.filter((p) => p.reviewId === m.id).map((p) => ({ id: p.id, status: p.status, method: p.method, decisionReasonCode: p.decisionReasonCode ?? null })),
  }]));
}

export async function generateMetadata({ params }: Props) {
  const t = await getT();
  const p = await load((await params).slug);
  if (!p) return { title: t("app.name") };
  const rating = p.ratingCount > 0 ? ` ${t("pages.product.meta.rated", { rating: Number(p.ratingAverage).toFixed(1), count: p.ratingCount })}` : "";
  const description = excerpt(`${p.name}${p.brandName ? ` ${t("pages.product.meta.by", { brand: p.brandName })}` : ""}: ${t("pages.product.meta.honest")}${rating} ${p.description ?? ""}`);
  const image = p.primaryImage?.url;
  return {
    title: `${p.name} · ${t("app.name")}`,
    description,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { title: p.name, description, url: `/products/${p.slug}`, type: "website", ...(image ? { images: [{ url: image }] } : {}) },
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const t = await getT();
  const slug = (await params).slug;
  const product = await load(slug);
  if (!product) {
    // A duplicate merged by an admin redirects (permanently) to the product it was merged into.
    const merged = await db.product.findUnique({ where: { slug }, select: { status: true, mergedInto: { select: { slug: true, status: true } } } });
    if (merged?.status === "MERGED" && merged.mergedInto?.status === "ACTIVE") permanentRedirect(`/products/${merged.mergedInto.slug}`);
    notFound();
  }
  const listState = parseReviewListState(await searchParams);
  const { page, verified: verifiedOnly } = listState;
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const [reviews, storeMeta, questions] = await Promise.all([
    listPublishedReviews(db, product.id, page, PAGE_SIZE, getStorage(), { verifiedOnly, viewerId, sort: listState.sort, stars: listState.stars, withMedia: listState.media }),
    db.product.findUnique({ where: { id: product.id }, select: { purchaseUrl: true, storePlatform: true, priceLabel: true, priceUpdatedAt: true, sellerId: true, createdById: true, seller: { select: { name: true, slug: true } } } }),
    listQuestions(db, product.id, viewerId),
  ]);
  // Only offer "Write a review" to people who can actually submit one: one review per person, and never from the business that
  // sells the product or whoever listed it (the API enforces both; this just avoids a form that can only fail).
  const [existingReview, insiderMember] = viewerId
    ? await Promise.all([
        db.review.findFirst({ where: { productId: product.id, authorId: viewerId, status: { not: "DELETED" } }, select: { id: true, status: true } }),
        storeMeta?.sellerId ? db.sellerMember.findFirst({ where: { sellerId: storeMeta.sellerId, userId: viewerId }, select: { userId: true } }) : null,
      ])
    : [null, null];
  const amazonLink = isAmazonLink(storeMeta?.purchaseUrl);
  const affiliate = hasAffiliateTag(storeMeta?.purchaseUrl, await effectiveAffiliateTags(db));
  const shownPrice = storeMeta ? publicPrice({ priceLabel: storeMeta.priceLabel, purchaseUrl: storeMeta.purchaseUrl }) : null;
  const isInsider = !!insiderMember || (!!viewerId && storeMeta?.createdById === viewerId);
  const canReview = !existingReview && !isInsider;
  // QA: the author always sees their own unpublished review here (in moderation, held, or not approved), with its status.
  const pending = viewerId && existingReview && existingReview.status !== "PUBLISHED"
    ? await db.review.findFirst({ where: { id: existingReview.id }, select: { id: true, rating: true, title: true, body: true, status: true } })
    : null;
  const pendingNotPublished = pending?.status === "REJECTED" || pending?.status === "REMOVED";
  const ownInfo = viewerId ? await loadOwn(viewerId, [...reviews.items.map((r) => r.id), ...(pending ? [pending.id] : [])]) : new Map<string, OwnReviewInfo>();
  // Seller members of a VERIFIED seller get a reply composer per review (the API re-checks everything, incl. 2FA and restrictions).
  const own = session?.user?.id ? await loadReplyContext(product.id, session.user.id, reviews.items.map((r) => r.id)) : null;
  const avg = Number(product.ratingAverage);
  const pages = Math.max(1, Math.ceil(reviews.total / PAGE_SIZE));
  const here = `/products/${product.slug}`;
  const viewer = { signedIn: !!viewerId, loginHref: `/login?callbackUrl=${encodeURIComponent(here)}` };
  // Keeps the chosen sort and filters when paging or toggling "verified only".
  const qs = (p: number, v: boolean) => reviewListHref(here, { ...listState, page: p, verified: v });
  const filtered = verifiedOnly || listState.stars !== null || listState.media;
  const specs = product.specs && typeof product.specs === "object" && !Array.isArray(product.specs) ? Object.entries(product.specs as Record<string, unknown>) : [];
  const base = `/products/${product.slug}`;
  const verifiedCount = product.verifiedRatingCount ?? 0;
  const hasVerified = verifiedCount > 0 && product.verifiedRatingAverage != null;
  const buyUrl = storeMeta?.purchaseUrl ? `/api/products/${product.id}/go` : null;
  const stripScore = product.external?.insight?.score ?? null;
  const stripSub = product.external?.rating != null ? `${product.external.rating.toFixed(1)} · ${(product.external.ratingCount ?? 0).toLocaleString("en-US")} ${product.external.source}` : product.ratingCount > 0 ? `${avg.toFixed(1)} · ${t("products.reviews", { count: product.reviewCount })}` : null;
  const accordion = "group rounded-[26px] bg-surface shadow-sm [&_summary::-webkit-details-marker]:hidden";
  const summaryCls = "flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 text-[0.95rem] font-bold text-text";
  // schema.org Product for search results. Google's review-snippet rules: only real, moderated reviews, and never reviews given in
  // exchange for something (even disclosed ones are left out of the markup); the aggregate is the moderated published average.
  const ldReviews = reviews.items.filter((r) => !r.incentive || r.incentive === "NONE").slice(0, 5);
  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(product.brandName ? { brand: { "@type": "Brand", name: product.brandName } } : {}),
    ...(product.description ? { description: excerpt(product.description, 500) } : {}),
    ...(product.primaryImage ? { image: [product.primaryImage.url] } : {}),
    url: absoluteUrl(`/products/${product.slug}`),
    ...(product.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(Number(product.ratingAverage).toFixed(2)), ratingCount: product.ratingCount, reviewCount: product.reviewCount, bestRating: 5, worstRating: 1 } } : {}),
    ...(ldReviews.length ? {
      review: ldReviews.map((r) => ({
        "@type": "Review",
        name: r.title,
        reviewBody: excerpt(r.body, 500),
        reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
        author: { "@type": "Person", name: r.author.displayName },
        ...(r.publishedAt ? { datePublished: new Date(r.publishedAt).toISOString().slice(0, 10) } : {}),
      })),
    } : {}),
  };
  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-12 pt-4 sm:px-4 md:px-6 md:pt-6 lg:px-8">
      {/* Browsers hide nonce values from the DOM, so React sees nonce="" on hydration: expected, not a real mismatch. */}
      <script type="application/ld+json" nonce={(await headers()).get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
      <nav aria-label={t("product.breadcrumb")} className="mb-4 hidden text-sm text-text-muted md:block">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/products" className="hover:text-link">{t("pages.product.shop")}</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href={`/products?category=${encodeURIComponent(product.category.slug)}`} className="hover:text-link">{product.category.name}</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="max-w-[16rem] truncate font-semibold text-text">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0">
          <ProductGallery name={product.name} images={product.gallery.length > 0 ? product.gallery : product.primaryImage ? [product.primaryImage] : []} transitionName={`product-img-${product.id}`} overlay={stripScore !== null || buyUrl ? (
            <>
              {stripScore !== null && <VerdictDial score={stripScore} className="h-12 w-12 text-[0.9rem]" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold sm:text-base">{product.name}</span>
                {stripSub && <span className="block truncate text-xs text-white/75">{stripSub}</span>}
              </span>
              {buyUrl && <a href={buyUrl} target="_blank" rel="noopener noreferrer sponsored" className="hidden h-10 shrink-0 items-center rounded-full bg-white px-5 text-sm font-bold text-[#101828] lg:inline-flex">{t("pages.product.buyOn", { store: storeMeta?.storePlatform || t("pages.product.store") })}</a>}
            </>
          ) : undefined} />
        </div>

        {/* Buy box */}
        <section aria-label={t("product.summary")} className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-link">{product.brandName || product.category.name}</p>
          <h1 className="mt-1.5 text-[1.6rem] font-bold leading-tight text-text md:text-[2.1rem]" style={{ viewTransitionName: `product-name-${product.id}` }}>{product.name}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {product.ratingCount > 0 ? (
              <a href="#reviews" className="inline-flex items-center gap-2 text-sm hover:text-link">
                <Stars value={avg} /><span aria-hidden="true" className="font-bold tabular-nums text-text">{avg.toFixed(1)}</span>
                <span className="text-text-muted underline-offset-4 hover:underline">{t("products.reviews", { count: product.reviewCount })}</span>
              </a>
            ) : <p className="text-sm text-text-muted">{t("products.noRatings")}</p>}
            {hasVerified && <Badge variant="verified"><BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />{t("product.verifiedRating", { rating: Number(product.verifiedRatingAverage).toFixed(1) })}</Badge>}
          </div>

          {shownPrice ? (
            <div className="mt-5">
              <p className="text-[1.75rem] font-bold tabular-nums tracking-tight text-text">{shownPrice}</p>
              {storeMeta?.priceUpdatedAt && (
                <p className="mt-0.5 text-xs text-text-muted">{t("product.priceAsOf", { date: storeMeta.priceUpdatedAt.toISOString().slice(0, 10), store: storeMeta.storePlatform || t("pages.product.theStore") })}</p>
              )}
            </div>
          ) : (
            <p className="mt-5 text-base font-semibold text-text-muted">{amazonLink ? t("product.priceOnAmazon") : t("pages.product.priceAtStore")}</p>
          )}

          <div className="mt-5 grid gap-2.5">
            {buyUrl && (
              <a href={buyUrl} target="_blank" rel="noopener noreferrer sponsored" className="apx-btn apx-btn-pill h-12 w-full text-[0.95rem]">
                <ShoppingBag aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
                <span>{t("pages.product.buyOn", { store: storeMeta?.storePlatform || t("pages.product.store") })}</span>
                <ExternalLink aria-hidden="true" className="h-4 w-4 opacity-80" strokeWidth={2} />
              </a>
            )}
            {buyUrl && affiliate && <p className="text-center text-xs text-text-muted">{t("product.affiliateDisclosure")}</p>}
            {canReview && (
              <Link href={`${base}/review`} className={buyUrl ? "apx-btn-soft h-12 w-full rounded-full text-[0.95rem]" : "apx-btn apx-btn-pill h-12 w-full text-[0.95rem]"}>
                <PenLine aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
                {t("product.writeReview")}
              </Link>
            )}
            {existingReview && !isInsider && (
              <a href={existingReview.status === "PUBLISHED" ? "#reviews" : "#your-review"} className="apx-btn-soft h-12 w-full rounded-full text-[0.95rem]">
                <PenLine aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
                {existingReview.status === "PUBLISHED" ? t("product.yourReview") : t("product.yourReviewPending")}
              </a>
            )}
            {isInsider && <p className="text-center text-xs text-text-muted">{t("product.insiderNote")}</p>}
          </div>

          {buyUrl && <BuyBar href={buyUrl} title={product.name} label={t("pages.product.buyOn", { store: storeMeta?.storePlatform || t("pages.product.store") })} />}

          <ul className="mt-6 grid gap-3 rounded-[26px] bg-surface p-5 text-sm shadow-sm">
            <li className="flex items-center gap-3">
              <span className="apx-tile apx-tile-green h-10 w-10 rounded-[10px]"><BadgeCheck aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} /></span>
              <span><span className="font-semibold text-text">{verifiedCount > 0 ? t(verifiedCount === 1 ? "pages.product.verifiedRatingsOne" : "pages.product.verifiedRatingsMany", { count: verifiedCount }) : t("pages.product.verifiedBadges")}</span><span className="block text-text-muted">{t("pages.product.receiptsChecked")}</span></span>
            </li>
            <li className="flex items-center gap-3">
              <span className="apx-tile apx-tile-purple h-10 w-10 rounded-[10px]"><ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} /></span>
              <span><span className="font-semibold text-text">{t("pages.product.moderated")}</span><span className="block text-text-muted">{t("pages.product.moderated.body")}</span></span>
            </li>
            <li className="flex items-center gap-3">
              <span className="apx-tile apx-tile-blue h-10 w-10 rounded-[10px]"><Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} /></span>
              <span>
                {storeMeta?.seller ? (
                  <><span className="font-semibold text-text">{t("pages.product.listedBy")} <Link href={`/sellers/${storeMeta.seller.slug}`} className="text-link hover:underline">{storeMeta.seller.name}</Link></span><span className="block text-text-muted">{t("pages.product.officialSeller")}</span></>
                ) : (
                  <><span className="font-semibold text-text">{product.category.name}</span><span className="block text-text-muted">{t("pages.product.communityListed")}</span></>
                )}
              </span>
            </li>
          </ul>

          <div className="mt-4 grid gap-3">
            {product.description && (
              <details open className={accordion}>
                <summary className={summaryCls}>{t("pages.product.description")}<ChevronDown aria-hidden="true" className="h-5 w-5 text-text-muted transition-transform group-open:rotate-180" strokeWidth={1.8} /></summary>
                <p className="whitespace-pre-line px-5 pb-5 text-[0.925rem] leading-relaxed text-text-muted">{product.description}</p>
              </details>
            )}
            {specs.length > 0 && (
              <details className={accordion}>
                <summary className={summaryCls}><span id="specs">{t("product.specs")}</span><ChevronDown aria-hidden="true" className="h-5 w-5 text-text-muted transition-transform group-open:rotate-180" strokeWidth={1.8} /></summary>
                <dl className="divide-y divide-border px-5 pb-3 text-sm">
                  {specs.map(([k, v]) => (<div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-text-muted">{k}</dt><dd className="text-end font-semibold text-text">{String(v)}</dd></div>))}
                </dl>
              </details>
            )}
          </div>
        </section>
      </div>

      {/* Reviews */}
      <section aria-labelledby="reviews" className="mt-12 scroll-mt-24 md:mt-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-link">{t("pages.product.community")}</p>
            <h2 id="reviews" className="mt-1 text-2xl font-bold text-text md:text-[1.75rem]">{t("product.reviewsHeading")}</h2>
          </div>
          {reviews.items.length > 0 && canReview && <Link href={`${base}/review`} className="apx-btn hidden md:inline-flex"><PenLine aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />{t("product.writeReview")}</Link>}
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-8">
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <RatingHistogram stacked average={product.ratingCount > 0 ? avg : null} count={product.ratingCount} histogram={product.ratingHistogram} t={t} />
            <p className="text-xs text-text-muted">{t("product.howChecked")} <Link href="/trust/how-reviews-work" className="font-semibold text-link hover:underline">{t("product.howCheckedLink")}</Link></p>
            {reviews.verified.of > 0 && (
              <div className="rounded-lg bg-surface p-4 shadow-sm" role="group" aria-label={t("product.filters")}>
                <p data-testid="verified-share" className="mb-3 text-sm text-text-muted">{t("product.verifiedShare", { count: reviews.verified.count, of: reviews.verified.of })}</p>
                <VerifiedFilter on={verifiedOnly} href={qs(1, !verifiedOnly)} />
              </div>
            )}
          </aside>

          <div className="min-w-0">
            {pending && (
              <div id="your-review" role="status" className={`scroll-mt-24 rounded-md p-3 text-sm font-medium ${pendingNotPublished ? "bg-danger-bg text-danger" : "bg-info-bg text-info"}`}>
                <p className="font-semibold">{pending.title}</p>
                <p className="mt-0.5">{pendingNotPublished ? t("product.ownNotPublished") : t("product.pendingNotice")} <Link href="/account/submissions" className="underline">{t("product.ownStatusLink")}</Link></p>
              </div>
            )}
            {pending && ownInfo.get(pending.id) && <OwnReviewActions level={3} reviewId={pending.id} rating={pending.rating} title={pending.title} body={pending.body} own={ownInfo.get(pending.id)!} />}
            <BuyerVerdictCard data={product.external} />
            <AiSummaryCard summary={product.aiSummary} />
            {product.ratingCount > 0 && (
              <div className="mt-6 first:mt-0">
                <ProductChartsLazy histogram={product.ratingHistogram} count={product.ratingCount} avg={avg}
                  verifiedAvg={product.verifiedRatingAverage == null ? null : Number(product.verifiedRatingAverage)} verifiedCount={verifiedCount} />
              </div>
            )}
            {product.ratingCount > 0 && (
              <div className="mt-6 first:mt-0"><ReviewListControls base={here} state={listState} histogram={Object.fromEntries(Object.entries(parseHistogram(product.ratingHistogram)).map(([k, v]) => [k, v]))} /></div>
            )}
            <p role="status" className="sr-only">{verifiedOnly ? t("product.showingVerified", { count: reviews.total }) : t("product.showing", { count: reviews.total })}</p>
            {reviews.items.length === 0 && filtered ? (
              <p className="mt-4 rounded-lg bg-surface p-5 text-sm shadow-sm">{verifiedOnly && listState.stars === null && !listState.media ? t("product.noVerified") : t("pages.product.noMatch")} <Link className="font-semibold text-link underline" href={`${reviewListHref(here, { page: 1, verified: false, sort: listState.sort, stars: null, media: false })}#reviews`}>{t("product.clearFilter")}</Link></p>
            ) : reviews.items.length === 0 ? (
              <div className="mt-4 first:mt-0"><EmptyState level={3} title={t("product.noReviews")} action={canReview ? <Link className="apx-btn apx-btn-pill" href={`${base}/review`}>{t("product.beFirst")}</Link> : undefined} /></div>
            ) : (
              <div className="mt-4 grid gap-4 first:mt-0">
                {reviews.items.map((r) => (
                  <ReviewCard key={r.id} viewer={viewer} review={own?.replies.has(r.id) ? { ...r, reply: null } : r}
                    ownBox={ownInfo.get(r.id) ? <OwnReviewActions reviewId={r.id} rating={r.rating} title={r.title} body={r.body} own={ownInfo.get(r.id)!} /> : undefined} replyBox={own && (own.replies.has(r.id) || !r.reply)
                    ? <SellerReplyBox reviewId={r.id} reviewer={r.author.displayName} sellerName={own.sellerName} initial={own.replies.get(r.id) ?? null} />
                    : undefined} />
                ))}
              </div>
            )}
            <Pagination page={page} pages={pages} href={(p) => `${qs(p, verifiedOnly)}#reviews`} />
          </div>
        </div>
      </section>

      {/* Questions & answers */}
      <section aria-labelledby="questions" className="mt-12 scroll-mt-24 md:mt-16">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-link">{t("pages.product.ask")}</p>
        <h2 id="questions" className="mt-1 text-2xl font-bold text-text md:text-[1.75rem]">{t("pages.product.qa")}{questions.total > 0 ? ` (${questions.total})` : ""}</h2>
        <div className="mt-5 max-w-3xl">
          <ProductQA productId={product.id} initial={questions.items} total={questions.total} signedIn={!!viewerId} viewerHandle={session?.user?.handle ?? null} loginHref={`/login?callbackUrl=${encodeURIComponent(`${here}#questions`)}`} />
        </div>
      </section>
    </main>
  );
}
