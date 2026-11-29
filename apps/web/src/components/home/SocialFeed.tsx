import Link from "next/link";
import { BadgeCheck, BookOpen, Camera, Compass, Dumbbell, Film, Headphones, Home, ImagePlus, Laptop, Layers, PenLine, Scale, ShieldCheck, Sparkles, Star, Watch } from "lucide-react";
import { cloudinaryDeliveryUrl, productImageUrl } from "@rp/core";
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
}: {
  viewerId?: string | null;
  viewerName?: string;
  filter?: FeedFilter;
  followedIds?: string[];
}) {
  const resolver = getImageResolver();
  const followWhere = filter === "following" ? { authorId: { in: followedIds.length ? followedIds : ["__none__"] } } : {};

  const [cats, socialPosts, reviews] = await Promise.all([
    listCategoryCounts(db, 10),
    filter === "reviews"
      ? Promise.resolve([])
      : db.socialPost
          .findMany({
            where: { status: "PUBLISHED", author: { status: "ACTIVE" }, ...followWhere },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 15,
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
            where: { status: "PUBLISHED", ...followWhere },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: 15,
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

  const feedItems = [
    ...socialPosts.map((p) => ({ type: "POST" as const, sortAt: p.createdAt.getTime(), post: p })),
    ...reviews.map((r) => ({ type: "REVIEW" as const, sortAt: r.publishedAt ? r.publishedAt.getTime() : 0, review: r })),
  ].sort((a, b) => b.sortAt - a.sortAt);

  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  const mediaUrlFor = (k: string | null | undefined) => {
    if (!k) return null;
    return cloud ? cloudinaryDeliveryUrl(cloud, k) : `${(process.env.MEDIA_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "")}/${k}`;
  };

  const highlights = [
    { href: "/products", label: "Explore", icon: Compass, accent: true },
    { href: "/products?verified=1", label: "Verified", icon: ShieldCheck, accent: true },
    { href: "/compare", label: "Compare", icon: Scale, accent: false },
    ...cats.map((c) => ({ href: `/products?category=${encodeURIComponent(c.slug)}`, label: c.name, icon: ringIcon(c.slug), accent: false })),
  ];

  return (
    <div className="space-y-4">
      {/* ApexFans-style Inline Quick Composer Card */}
      <section aria-label="Quick create" className="rounded-2xl border border-border bg-surface p-3.5 shadow-xs">
        <div className="flex items-center gap-3">
          <Avatar name={viewerName} size="sm" />
          <Link
            href="/create"
            className="flex-1 rounded-full border border-border bg-bg-subtle px-4 py-2 text-sm text-text-muted transition-colors hover:border-border-strong hover:text-text"
          >
            Share a photo, reel, or product review…
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-2.5">
          <Link
            href="/create?mode=PHOTO"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold text-text-muted transition-colors hover:bg-bg-subtle hover:text-text"
          >
            <ImagePlus aria-hidden="true" className="h-4 w-4 text-primary" strokeWidth={1.8} />
            <span>Photo</span>
          </Link>
          <Link
            href="/create?mode=REEL"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold text-text-muted transition-colors hover:bg-bg-subtle hover:text-text"
          >
            <Film aria-hidden="true" className="h-4 w-4 text-primary" strokeWidth={1.8} />
            <span>Reel</span>
          </Link>
          <Link
            href="/create?mode=REVIEW"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold text-text-muted transition-colors hover:bg-bg-subtle hover:text-text"
          >
            <Star aria-hidden="true" className="h-4 w-4 text-star" strokeWidth={1.8} />
            <span>Review</span>
          </Link>
        </div>
      </section>

      {/* Feed Filter Tabs: For You · Following · Photos & Reels · Reviews */}
      <nav aria-label="Feed filter" className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {(
          [
            { key: "all", label: "For You", href: "/" },
            { key: "following", label: "Following", href: "/?feed=following" },
            { key: "media", label: "Photos & Reels", href: "/?feed=media" },
            { key: "reviews", label: "Reviews", href: "/?feed=reviews" },
          ] as const
        ).map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={filter === tab.key ? "page" : undefined}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab.key
                ? "border-text bg-text text-bg"
                : "border-border bg-surface text-text-muted hover:text-text"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {/* Instagram-style Stories / Highlights strip */}
      <section aria-label="Highlights" className="overflow-hidden rounded-2xl border border-border bg-surface px-3 py-3.5 shadow-xs">
        <ul className="flex gap-4 overflow-x-auto pb-1">
          {highlights.map((h) => {
            const Icon = h.icon;
            return (
              <li key={`${h.href}-${h.label}`} className="shrink-0">
                <Link href={h.href} className="group flex w-16 flex-col items-center gap-1.5 text-center">
                  <span className={`inline-flex h-14 w-14 items-center justify-center rounded-full p-[2.5px] transition-transform group-hover:scale-105 motion-reduce:transition-none ${h.accent ? "bg-gradient-brand" : "bg-border-strong/40"}`}>
                    <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-surface bg-bg-subtle text-text">
                      <Icon aria-hidden="true" className="h-5 w-5 text-primary" />
                    </span>
                  </span>
                  <span className="w-full truncate text-[11px] font-medium text-text-muted group-hover:text-text">{h.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Instagram-style Vertical Feed (Photos, Reels & Product Reviews) */}
      {feedItems.length === 0 ? (
        <section className="rounded-xl border border-border bg-surface p-8 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-bg-subtle text-text">
            <PenLine aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-4 text-lg font-semibold tracking-tight text-text">No posts yet</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-text-muted">
            Share a photo, upload a short video reel, or write your first product review to start the feed.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/create" className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover">
              <PenLine aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              Create post
            </Link>
            <Link href="/products" className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-bg-subtle">
              <Compass aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              Explore
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {feedItems.map((item) => {
            if (item.type === "POST") {
              const p = item.post;
              const isVideo = p.kind === "REEL";
              const url = mediaUrlFor(p.mediaKey);
              const date = new Date(p.createdAt).toISOString().slice(0, 10);
              const hasTrustRing = p.author.trustBand === "HIGH";
              return (
                <article key={`post-${p.id}`} className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link href={`/u/${p.author.handle}`} className={`shrink-0 rounded-full p-[2px] ${hasTrustRing ? "bg-gradient-brand" : "bg-border"}`}>
                        <span className="block rounded-full border-2 border-surface">
                          <Avatar name={p.author.displayName} size="sm" />
                        </span>
                      </Link>
                      <div className="min-w-0">
                        <Link href={`/u/${p.author.handle}`} className="block truncate text-sm font-semibold text-text hover:underline">
                          @{p.author.handle}
                        </Link>
                        <p className="truncate text-xs text-text-muted">{isVideo ? "Reel" : "Photo"} · {date}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {viewerId !== p.authorId && (
                        <PostFollowButton
                          authorId={p.authorId}
                          initialFollowId={followByAuthor.get(p.authorId) ?? null}
                          signedIn={!!viewerId}
                        />
                      )}
                      <Link
                        href={`/p/${p.id}`}
                        className="shrink-0 rounded-full bg-bg-subtle px-3 py-1 text-xs font-semibold text-text hover:bg-primary-subtle hover:text-on-primary-subtle"
                      >
                        Open
                      </Link>
                    </div>
                  </div>

                  {url && (
                    isVideo ? (
                      <div className="relative aspect-[4/5] max-h-[540px] w-full overflow-hidden border-y border-border bg-bg-inverse">
                        <video src={url} controls playsInline preload="metadata" className="h-full w-full object-contain" />
                        <span className="pointer-events-none absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-bg-inverse/80 px-2.5 py-0.5 text-[11px] font-semibold text-on-primary">
                          <Film aria-hidden="true" className="h-3 w-3" />
                          Reel
                        </span>
                      </div>
                    ) : (
                      <Link href={`/p/${p.id}`} className="relative block aspect-square max-h-[540px] w-full overflow-hidden border-y border-border bg-bg-subtle">
                        <img src={url} alt={p.caption || `${p.author.displayName}'s photo`} loading="lazy" className="h-full w-full object-cover" />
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
              <article key={`review-${r.id}`} className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
                {/* Post Header */}
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Link href={`/u/${r.author.handle}`} className={`shrink-0 rounded-full p-[2px] ${hasTrustRing ? "bg-gradient-brand" : "bg-border"}`}>
                      <span className="block rounded-full border-2 border-surface">
                        <Avatar name={r.author.displayName} size="sm" />
                      </span>
                    </Link>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/u/${r.author.handle}`} className="truncate text-sm font-semibold text-text hover:underline">
                          @{r.author.handle}
                        </Link>
                        {isVerified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">
                            <BadgeCheck aria-hidden="true" className="h-3 w-3" />
                            Verified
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
                    className="shrink-0 rounded-full bg-bg-subtle px-3 py-1 text-xs font-semibold text-text hover:bg-primary-subtle hover:text-on-primary-subtle"
                  >
                    Review
                  </Link>
                </div>

                {/* Visual Media Stage (Video Reel, Uploaded Photo, Product Image, or Clean Rating Card) */}
                {videoUrl ? (
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-y border-border bg-bg-inverse">
                    <video src={videoUrl} controls playsInline preload="metadata" className="h-full w-full object-contain" />
                    <span className="pointer-events-none absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-bg-inverse/80 px-2.5 py-0.5 text-[11px] font-semibold text-on-primary">
                      <Film aria-hidden="true" className="h-3 w-3" />
                      Reel
                    </span>
                  </div>
                ) : (
                  <Link href={`/products/${r.product.slug}`} className="relative block aspect-[4/3] w-full overflow-hidden border-y border-border bg-bg-subtle">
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
                <div className="px-4 pb-4 pt-1">
                  <div className="flex items-center gap-2">
                    <Stars value={r.rating} />
                    <span className="text-xs font-medium text-text-muted">{r.product.category.name}</span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-text">
                    <Link href={`/products/${r.product.slug}#rv-${r.id}`} className="hover:underline">{r.title}</Link>
                  </h3>
                  <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-text-muted">
                    <Link href={`/u/${r.author.handle}`} className="me-1.5 font-semibold text-text hover:underline">@{r.author.handle}</Link>
                    {r.body}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SocialFeedFallback() {
  return (
    <div aria-hidden="true" className="space-y-5">
      <div className="h-24 rounded-2xl border border-border bg-surface" />
      <div className="h-96 rounded-2xl border border-border bg-surface" />
    </div>
  );
}
