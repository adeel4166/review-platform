import Link from "next/link";
import { ArrowUpRight, BadgeCheck, BookOpen, Camera, Compass, Dumbbell, Film, Headphones, Home, ImagePlus, Laptop, Layers, PenLine, Scale, ShieldCheck, Sparkles, Star, Watch } from "lucide-react";
import { cloudinaryDeliveryUrl, productImageUrl } from "@rp/core";
import { getT } from "@/i18n/server";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { listCategoryCounts } from "@/server/home-stats";
import { Avatar } from "../ui/Avatar";
import { Stars } from "../Stars";
import { FeedPostActions } from "./FeedPostActions";
import { PostFollowButton } from "./PostFollowButton";
import { SocialPostActions } from "./SocialPostActions";

function ringIcon(slug: string) {
  const s = slug.toLowerCase();
  if (s.includes("audio") || s.includes("headphone") || s.includes("electron")) return Headphones;
  if (s.includes("home") || s.includes("kitchen")) return Home;
  if (s.includes("book")) return BookOpen;
  if (s.includes("laptop") || s.includes("comput") || s.includes("tech")) return Laptop;
  if (s.includes("camera") || s.includes("photo")) return Camera;
  if (s.includes("watch") || s.includes("wear")) return Watch;
  if (s.includes("fit") || s.includes("sport") || s.includes("outdoor")) return Dumbbell;
  if (s.includes("beauty") || s.includes("care")) return Sparkles;
  return Layers;
}

export type FeedFilter = "all" | "following" | "media" | "reviews";

export async function SocialFeed({
  viewerId = null,
  viewerName = "Me",
  filter = "all",
  followedIds = [],
  before,
}: {
  viewerId?: string | null;
  viewerName?: string;
  filter?: FeedFilter;
  followedIds?: string[];
  /** Pagination cursor: only items older than this epoch-ms are shown ("Load older posts"). */
  before?: number;
}) {
  const t = await getT();
  const resolver = getImageResolver();
  const followWhere = filter === "following" ? { authorId: { in: followedIds.length ? followedIds : ["__none__"] } } : {};

  const [cats, socialPosts, reviews] = await Promise.all([
    listCategoryCounts(db, 10),
    filter === "reviews"
      ? Promise.resolve([])
      : db.socialPost
          .findMany({
            where: { status: "PUBLISHED", author: { status: "ACTIVE" }, ...followWhere, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: FEED_PAGE + 1,
            select: {
              id: true,
              authorId: true,
              kind: true,
              caption: true,
              mediaKey: true,
              likesCount: true,
              commentsCount: true,
              createdAt: true,
              author: { select: { handle: true, displayName: true, trustBand: true } },
            },
          })
          .catch(() => []),
    filter === "media"
      ? Promise.resolve([])
      : db.review
          .findMany({
            where: { status: "PUBLISHED", ...followWhere, ...(before ? { publishedAt: { lt: new Date(before) } } : {}) },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: FEED_PAGE + 1,
            select: {
              id: true,
              rating: true,
              title: true,
              body: true,
              publishedAt: true,
              verifiedPurchaseAt: true,
              verifiedBuyer: true,
              helpfulCount: true,
              author: { select: { handle: true, displayName: true, trustBand: true } },
              media: {
                where: { status: "READY", bucket: "PUBLIC" },
                orderBy: { createdAt: "asc" },
                take: 1,
                select: { kind: true, mediumKey: true, thumbKey: true, videoKey: true },
              },
              product: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  brandName: true,
                  category: { select: { name: true } },
                  images: { where: { publishedAt: { not: null } }, orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 1, select: { publicId: true, format: true, alt: true } },
                },
              },
            },
          })
          .catch(() => []),
  ]);

  const postIds = socialPosts.map((p) => p.id);
  const authorIds = Array.from(new Set(socialPosts.map((p) => p.authorId).filter((id) => id !== viewerId)));
  const [viewerLikes, viewerBookmarks, viewerFollows] = viewerId
    ? await Promise.all([
        postIds.length
          ? db.socialPostLike.findMany({ where: { userId: viewerId, postId: { in: postIds } }, select: { postId: true } }).catch(() => [])
          : Promise.resolve([]),
        postIds.length
          ? db.socialPostBookmark.findMany({ where: { userId: viewerId, postId: { in: postIds } }, select: { postId: true } }).catch(() => [])
          : Promise.resolve([]),
        authorIds.length
          ? db.follow.findMany({ where: { followerId: viewerId, targetType: "USER", followedUserId: { in: authorIds } }, select: { id: true, followedUserId: true } }).catch(() => [])
          : Promise.resolve([]),
      ])
    : [[], [], []];
  const likedSet = new Set(viewerLikes.map((l) => l.postId));
  const savedSet = new Set(viewerBookmarks.map((b) => b.postId));
  const followByAuthor = new Map(viewerFollows.filter((f) => f.followedUserId).map((f) => [f.followedUserId!, f.id]));

  const merged = [
    ...socialPosts.map((p) => ({ type: "POST" as const, sortAt: p.createdAt.getTime(), post: p })),
    ...reviews.map((r) => ({ type: "REVIEW" as const, sortAt: r.publishedAt ? r.publishedAt.getTime() : 0, review: r })),
  ].sort((a, b) => b.sortAt - a.sortAt);
  const feedItems = merged.slice(0, FEED_PAGE);
  // Cursor for the next page: the oldest item shown. Present only when more items exist beyond this page.
  const nextBefore = merged.length > FEED_PAGE ? feedItems[feedItems.length - 1]?.sortAt : undefined;
  const olderHref = nextBefore ? `/?${new URLSearchParams({ ...(filter !== "all" ? { feed: filter } : {}), before: String(nextBefore) }).toString()}` : null;

  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  const mediaUrlFor = (k: string | null | undefined) => {
    if (!k) return null;
    return cloud ? cloudinaryDeliveryUrl(cloud, k) : `${(process.env.MEDIA_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "")}/${k}`;
  };

  const highlights = [
    { href: "/products", label: t("feed.explore"), icon: Compass, accent: true },
    { href: "/products?verified=1", label: t("feed.verified"), icon: ShieldCheck, accent: true },
    { href: "/compare", label: t("shell.title.compare"), icon: Scale, accent: false },
    ...cats.map((c) => ({ href: `/products?category=${encodeURIComponent(c.slug)}`, label: c.name, icon: ringIcon(c.slug), accent: false })),
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* ApexFans story ring strip */}
      <section aria-label={t("feed.highlights")} className="overflow-hidden rounded-lg bg-surface px-3 py-4 shadow-sm sm:px-5 sm:py-5">
        <ul className="apx-strip apx-fade-end -mx-1 flex gap-3 overflow-x-auto px-1 sm:gap-4">
          {highlights.map((h) => {
            const Icon = h.icon;
            return (
              <li key={`${h.href}-${h.label}`} className="shrink-0">
                <Link href={h.href} className="group flex w-[70px] select-none flex-col items-center gap-1.5 text-center transition-transform [-webkit-tap-highlight-color:transparent] hover:-translate-y-0.5 motion-reduce:transition-none">
                  <span className={`inline-flex h-16 w-16 items-center sm:h-[68px] sm:w-[68px] justify-center rounded-full p-[2.5px] ${h.accent ? "apx-story-ring" : "bg-border-strong/40"}`}>
                    <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-surface bg-primary-subtle text-link">
                      <Icon aria-hidden="true" className="h-6 w-6" strokeWidth={1.6} />
                    </span>
                  </span>
                  <span className="w-full truncate text-[0.72rem] font-medium text-text-muted group-hover:text-link">{h.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      {/* ApexFans-style Inline Quick Composer Card (signed-in only; guests get the landing hero instead) */}
      {viewerId && (
      <section aria-label={t("feed.quickCreate")} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-3">
          <Avatar name={viewerName} size="md" />
          <Link
            href="/create"
            className="flex min-h-[3.25rem] flex-1 items-center rounded-md bg-bg px-4 text-[0.95rem] text-text-muted transition-shadow hover:ring-2 hover:ring-primary/40"
          >
            {t("feed.quickCreate.prompt")}
          </Link>
        </div>
        <div className="apx-dashed-top mt-4 grid grid-cols-3 gap-2.5 pt-4">
          <Link
            href="/create?mode=PHOTO"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-bg text-[0.8rem] font-semibold text-text-muted transition-colors hover:bg-primary-subtle hover:text-link"
          >
            <ImagePlus aria-hidden="true" className="h-4 w-4 text-link" strokeWidth={1.8} />
            <span>{t("feed.photo")}</span>
          </Link>
          <Link
            href="/create?mode=REEL"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-bg text-[0.8rem] font-semibold text-text-muted transition-colors hover:bg-primary-subtle hover:text-link"
          >
            <Film aria-hidden="true" className="h-4 w-4 text-link" strokeWidth={1.8} />
            <span>{t("feed.reel")}</span>
          </Link>
          <Link
            href="/create?mode=REVIEW"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-bg text-[0.8rem] font-semibold text-text-muted transition-colors hover:bg-primary-subtle hover:text-link"
          >
            <Star aria-hidden="true" className="h-4 w-4 text-star" strokeWidth={1.8} />
            <span>{t("feed.review")}</span>
          </Link>
        </div>
      </section>
      )}

      {/* Feed Filter Tabs: For You · Following · Photos & Reels · Reviews */}
      <nav aria-label={t("feed.filter")} className="apx-strip apx-fade-end flex items-center gap-2 overflow-x-auto">
        {(
          [
            { key: "all", label: t("feed.filter.forYou"), href: "/" },
            { key: "following", label: t("follow.following"), href: "/?feed=following" },
            { key: "media", label: t("feed.filter.media"), href: "/?feed=media" },
            { key: "reviews", label: t("profile.reviews"), href: "/?feed=reviews" },
          ] as const
        ).filter((tab) => viewerId || tab.key !== "following").map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={filter === tab.key ? "page" : undefined}
            className={`shrink-0 rounded-full border px-3.5 py-1 text-[0.85rem] font-semibold transition-colors ${
              filter === tab.key
                ? "border-primary bg-primary text-on-primary shadow-glow"
                : "border-surface bg-surface text-text-muted hover:border-primary hover:bg-primary hover:text-on-primary"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {/* Instagram-style Vertical Feed (Photos, Reels & Product Reviews) */}
      {feedItems.length === 0 ? (
        <section className="rounded-lg bg-surface p-10 text-center shadow-sm">
          <div className="apx-tile apx-tile-purple mx-auto h-16 w-16 rounded-2xl">
            <PenLine aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-text">{t("feed.empty.title")}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-text-muted">
            {t("feed.empty.body")}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/create" className="apx-btn apx-btn-pill">
              <PenLine aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              {t("shell.createPost")}
            </Link>
            <Link href="/products" className="apx-btn-soft min-h-[2.9rem] rounded-full px-6 text-sm">
              <Compass aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              {t("feed.explore")}
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          {feedItems.map((item) => {
            if (item.type === "POST") {
              const p = item.post;
              const isVideo = p.kind === "REEL";
              const url = mediaUrlFor(p.mediaKey);
              const date = new Date(p.createdAt).toISOString().slice(0, 10);
              const hasTrustRing = p.author.trustBand === "HIGH";
              return (
                <article key={`post-${p.id}`} className="overflow-hidden rounded-lg bg-surface pb-1 shadow-sm">
                  <div className="flex items-center justify-between gap-3 px-4 pb-3.5 pt-4 sm:px-6 sm:pb-4 sm:pt-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link href={`/u/${p.author.handle}`} className={`shrink-0 rounded-full p-[2px] ${hasTrustRing ? "apx-story-ring" : "bg-transparent"}`}>
                        <span className="block rounded-full border-2 border-surface">
                          <Avatar name={p.author.displayName} size="sm" />
                        </span>
                      </Link>
                      <div className="min-w-0">
                        <Link href={`/u/${p.author.handle}`} className="block truncate text-[0.95rem] font-semibold text-link hover:text-primary-hover">
                          @{p.author.handle}
                        </Link>
                        <p className="truncate text-[0.8rem] text-text-muted">{isVideo ? t("feed.reel") : t("feed.photo")} · {date}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {viewerId !== p.authorId && (
                        <PostFollowButton
                          authorId={p.authorId}
                          initialFollowId={followByAuthor.get(p.authorId) ?? null}
                          signedIn={!!viewerId}
                        />
                      )}
                      <Link
                        href={`/p/${p.id}`}
                        aria-label={t("feed.openPost")} title={t("feed.openPost")}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg text-text-muted transition-colors hover:bg-primary-subtle hover:text-link"
                      >
                        <ArrowUpRight aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
                      </Link>
                    </div>
                  </div>

                  {url && (
                    isVideo ? (
                      <div className="relative mx-4 sm:mx-6 aspect-[4/5] max-h-[540px] w-[calc(100%-2rem)] sm:w-[calc(100%-3rem)] overflow-hidden rounded-[14px] bg-bg-inverse">
                        <video src={url} controls playsInline preload="metadata" className="h-full w-full object-contain" />
                        <span className="pointer-events-none absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-bg-inverse/80 px-2.5 py-0.5 text-[11px] font-semibold text-on-primary">
                          <Film aria-hidden="true" className="h-3 w-3" />
                          {t("feed.reel")}
                        </span>
                      </div>
                    ) : (
                      <Link href={`/p/${p.id}`} className="group/media relative mx-4 sm:mx-6 block aspect-square max-h-[540px] w-[calc(100%-2rem)] sm:w-[calc(100%-3rem)] overflow-hidden rounded-[14px] bg-bg">
                        <img src={url} alt={p.caption || t("feed.photoAlt", { name: p.author.displayName })} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover/media:scale-[1.03] motion-reduce:transition-none" />
                      </Link>
                    )
                  )}

                  <SocialPostActions
                    postId={p.id}
                    caption={p.caption}
                    authorHandle={p.author.handle}
                    initialLikesCount={p.likesCount}
                    initialCommentsCount={p.commentsCount}
                    initialLiked={likedSet.has(p.id)}
                    initialSaved={savedSet.has(p.id)}
                    signedIn={!!viewerId}
                    isOwn={viewerId === p.authorId}
                  />
                </article>
              );
            }

            const r = item.review;
            const firstMedia = r.media[0];
            const videoUrl = firstMedia?.kind === "VIDEO" ? mediaUrlFor(firstMedia.videoKey) : null;
            const reviewPhotoUrl = firstMedia?.kind === "IMAGE" ? mediaUrlFor(firstMedia.mediumKey ?? firstMedia.thumbKey) : null;
            const img = r.product.images[0];
            const imgUrl = reviewPhotoUrl ?? (img?.publicId ? productImageUrl(img.publicId, img.format, resolver) : null);
            const date = r.publishedAt ? new Date(r.publishedAt).toISOString().slice(0, 10) : null;
            const isVerified = !!(r.verifiedPurchaseAt || r.verifiedBuyer);
            const hasTrustRing = r.author.trustBand === "HIGH" || isVerified;

            return (
              <article key={`review-${r.id}`} className="overflow-hidden rounded-lg bg-surface pb-1 shadow-sm">
                {/* Post Header */}
                <div className="flex items-center justify-between gap-3 px-4 pb-3.5 pt-4 sm:px-6 sm:pb-4 sm:pt-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <Link href={`/u/${r.author.handle}`} className={`shrink-0 rounded-full p-[2px] ${hasTrustRing ? "apx-story-ring" : "bg-transparent"}`}>
                      <span className="block rounded-full border-2 border-surface">
                        <Avatar name={r.author.displayName} size="sm" />
                      </span>
                    </Link>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/u/${r.author.handle}`} className="truncate text-[0.95rem] font-semibold text-link hover:text-primary-hover">
                          @{r.author.handle}
                        </Link>
                        {isVerified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">
                            <BadgeCheck aria-hidden="true" className="h-3 w-3" />
                            {t("feed.verified")}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-text-muted">
                        <Link href={`/products/${r.product.slug}`} className="hover:underline">{r.product.name}</Link>
                        {date ? ` · ${date}` : ""}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/products/${r.product.slug}`}
                    className="shrink-0 rounded-full bg-primary-subtle px-4 py-1.5 text-xs font-bold text-on-primary-subtle transition-colors hover:bg-primary hover:text-on-primary"
                  >
                    {t("feed.review")}
                  </Link>
                </div>

                {/* Visual Media Stage (Video Reel, Uploaded Photo, Product Image, or Clean Rating Card) */}
                {videoUrl ? (
                  <div className="relative mx-4 sm:mx-6 aspect-[4/3] w-[calc(100%-2rem)] sm:w-[calc(100%-3rem)] overflow-hidden rounded-[14px] bg-bg-inverse">
                    <video src={videoUrl} controls playsInline preload="metadata" className="h-full w-full object-contain" />
                    <span className="pointer-events-none absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-bg-inverse/80 px-2.5 py-0.5 text-[11px] font-semibold text-on-primary">
                      <Film aria-hidden="true" className="h-3 w-3" />
                      {t("feed.reel")}
                    </span>
                  </div>
                ) : (
                  <Link href={`/products/${r.product.slug}`} className="relative mx-4 sm:mx-6 block aspect-[4/3] w-[calc(100%-2rem)] sm:w-[calc(100%-3rem)] overflow-hidden rounded-[14px] bg-bg">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={img?.alt || r.title}
                        loading="lazy"
                        className={`h-full w-full ${reviewPhotoUrl ? "object-cover" : "object-contain p-6"}`}
                      />
                    ) : (
                      <div className="relative flex h-full w-full flex-col items-center justify-center bg-gradient-hero-mesh p-6 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-text shadow-xs">
                          {r.product.category.name}
                        </span>
                        <p className="mt-3 max-w-md text-xl font-bold tracking-tight text-text">{r.product.name}</p>
                        <div className="mt-2 flex items-center gap-1.5 text-star">
                          <Star aria-hidden="true" className="h-5 w-5 fill-current" />
                          <span className="text-lg font-bold tabular-nums text-text">{r.rating}.0 / 5</span>
                        </div>
                      </div>
                    )}
                    <span className="absolute bottom-3 start-3 inline-flex items-center gap-1 rounded-full border border-glass-border bg-glass-strong px-2.5 py-1 text-xs font-bold tabular-nums text-text shadow-sm backdrop-blur">
                      <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current text-star" />
                      {r.rating}.0
                    </span>
                  </Link>
                )}

                {/* Instagram Action Bar */}
                <FeedPostActions reviewId={r.id} productSlug={r.product.slug} helpfulCount={r.helpfulCount} />

                {/* Caption */}
                <div className="px-4 pb-5 pt-1 sm:px-6 sm:pb-6">
                  <div className="flex items-center gap-2">
                    <Stars value={r.rating} />
                    <span className="text-xs font-medium text-text-muted">{r.product.category.name}</span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-text">
                    <Link href={`/products/${r.product.slug}#rv-${r.id}`} className="hover:underline">{r.title}</Link>
                  </h3>
                  <p className="mt-1 line-clamp-3 text-[0.925rem] leading-relaxed text-text-muted">
                    <Link href={`/u/${r.author.handle}`} className="me-1.5 font-semibold text-text hover:underline">@{r.author.handle}</Link>
                    {r.body}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {(olderHref || before) && (
        <nav aria-label={t("feed.pages")} className="flex items-center justify-center gap-3 pb-2">
          {before && <Link href={filter !== "all" ? `/?feed=${filter}` : "/"} className="apx-btn-soft min-h-10 px-5 text-sm">{t("feed.newest")}</Link>}
          {olderHref && <Link href={olderHref} className="apx-btn apx-btn-pill min-h-10 px-6 text-sm">{t("feed.older")}</Link>}
        </nav>
      )}
    </div>
  );
}

/** Items per feed page (posts and reviews merged by date). */
const FEED_PAGE = 15;

export function SocialFeedFallback() {
  return (
    <div aria-hidden="true" className="space-y-5">
      <div className="h-24 rounded-lg bg-surface shadow-sm" />
      <div className="h-96 rounded-lg bg-surface shadow-sm" />
    </div>
  );
}
