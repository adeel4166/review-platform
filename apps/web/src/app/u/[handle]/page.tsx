import Link from "next/link";
import { pageUser } from "@/server/page-auth";
import { notFound } from "next/navigation";
import { BadgeCheck, Bookmark, Camera, Film, Grid3X3, Heart, MessageCircle, Plus, Settings, Star, Store } from "lucide-react";
import { cloudinaryDeliveryUrl } from "@rp/core";
import { db } from "@/server/db";
import { getT } from "@/i18n/server";
import { getPublicProfile, listUserPosts, listUserReviews, type UserPostItem } from "@/server/social";
import { FollowButton } from "@/components/profile/FollowButton";
import { BlockButton } from "@/components/profile/BlockButton";
import { ProfileAvatarUploader, ProfileCoverBanner } from "@/components/profile/ProfileMediaControls";
import { ProfileStatsBar } from "@/components/profile/ProfileStatsBar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { TrustBand } from "@/components/TrustBand";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) { const t = await getT(); return { title: `@${(await params).handle} · ${t("app.name")}` }; }

type ProfileTab = "posts" | "reels" | "reviews";

function resolveThumbUrl(cloudName: string, key: string, isVideo: boolean) {
  if (!cloudName) return null;
  if (isVideo) {
    return `https://res.cloudinary.com/${cloudName}/video/upload/c_fill,w_540,h_720,q_auto:good,f_jpg,so_1/${key.replace(/\.\w+$/, ".jpg")}`;
  }
  return cloudinaryDeliveryUrl(cloudName, key);
}

/** Instagram-style public profile with separate Posts, Reels, and Reviews sections. */
export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ tab?: string; verified?: string; sort?: string }>;
}) {
  const t = await getT();
  const { handle } = await params;
  const sp = await searchParams;
  // Profiles are for signed-in members only.
  const viewer = (await pageUser(`/u/${handle}`)).id;

  const tab: ProfileTab =
    sp.tab === "reels"
      ? "reels"
      : sp.tab === "reviews" || sp.verified === "1" || sp.sort === "helpful"
        ? "reviews"
        : "posts";

  let profile;
  let posts: { items: UserPostItem[] } = { items: [] };
  let reviews: Awaited<ReturnType<typeof listUserReviews>> = { items: [] };
  try {
    profile = await getPublicProfile(db, handle, viewer);
    if (tab === "posts") {
      posts = await listUserPosts(db, handle, viewer);
    } else if (tab === "reels") {
      posts = await listUserPosts(db, handle, viewer, "REEL");
    } else {
      reviews = await listUserReviews(db, handle, viewer, {
        verified: sp.verified === "1",
        sort: sp.sort === "helpful" ? "helpful" : "recent",
      });
    }
  } catch {
    notFound();
  }

  const target = await db.user.findUnique({ where: { handle: profile.handle }, select: { id: true } });
  const follow = viewer && target && viewer !== target.id
    ? await db.follow.findFirst({ where: { followerId: viewer, followedUserId: target.id }, select: { id: true } })
    : null;

  const isOwn = !!viewer && !!target && viewer === target.id;
  const blockedByViewer = viewer && target && !isOwn
    ? !!(await db.userBlock.findFirst({ where: { blockerId: viewer, blockedId: target.id }, select: { blockerId: true } }).catch(() => null))
    : false;
  const ownSeller = isOwn
    ? await db.sellerMember.findFirst({ where: { userId: viewer }, select: { sellerId: true } }).catch(() => null)
    : null;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  const avatarUrl = profile.avatarKey && cloudName ? cloudinaryDeliveryUrl(cloudName, profile.avatarKey) : null;
  const coverUrl = profile.coverKey && cloudName ? cloudinaryDeliveryUrl(cloudName, profile.coverKey) : null;

  return (
    <main className="mx-auto max-w-[935px] pb-10 sm:px-6 sm:pt-6">
      {/* Clean Instagram-inspired Profile Header with optional Cover Banner */}
      <header className="overflow-hidden bg-surface shadow-sm sm:rounded-lg">
        {/* Compact Cover Banner */}
        <div className="overflow-hidden">
          <ProfileCoverBanner initialUrl={coverUrl} isOwn={isOwn} />
        </div>

        <div className="px-4 pb-6 pt-3 sm:px-6">
          {/* Row 1: Avatar overlapping cover + Handle & Stats cleanly BELOW cover (zero text overlap!) */}
          <div className="flex items-start gap-5 sm:gap-8">
            <div className="relative z-10 -mt-12 shrink-0 sm:-mt-14">
              <ProfileAvatarUploader name={profile.displayName} initialUrl={avatarUrl} isOwn={isOwn} />
            </div>

            <div className="min-w-0 flex-1 space-y-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-bold text-text sm:text-[1.35rem]">{profile.handle}</h1>
                {isOwn && (
                  <Link
                    href="/account/profile"
                    aria-label={t("pages.blocked.back")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-bg-subtle hover:text-text"
                  >
                    <Settings aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
                  </Link>
                )}
              </div>

              {/* Clean Instagram Inline Stats (zero grey box clutter) */}
              <ProfileStatsBar
                handle={profile.handle}
                postsCount={profile.postsCount}
                reviewsCount={profile.counts.reviews}
                followersCount={profile.counts.followers}
                followingCount={profile.counts.following}
                isOwn={isOwn}
              />
            </div>
          </div>

          {/* Row 2: Display Name, Bio & subtle Trust pill */}
          <div className="mt-4 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-text">{profile.displayName}</p>
              <span className="scale-90 origin-left"><TrustBand band={profile.band} /></span>
            </div>
            {profile.bio && (
              <p className="max-w-reading whitespace-pre-wrap break-words text-sm leading-relaxed text-text">
                {profile.bio}
              </p>
            )}
            <p className="text-xs text-text-muted">{t("profile.since", { year: profile.memberSinceYear })}</p>
          </div>

          {/* Row 3: Exact Instagram 2-column full-width Action Buttons */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md">
            {viewer && target && !isOwn ? (
              <>
                <div className="col-span-2">
                  <FollowButton userId={target.id} handle={profile.handle} followId={follow?.id ?? null} />
                </div>
                <BlockButton userId={target.id} handle={profile.handle} initiallyBlocked={blockedByViewer} />
              </>
            ) : !viewer ? (
              <Link
                className="apx-btn col-span-2 h-10"
                href={`/login?callbackUrl=/u/${profile.handle}`}
              >
                {t("profile.signInToFollow")}
              </Link>
            ) : (
              <>
                <Link
                  href="/account/profile"
                  className="inline-flex h-9 items-center justify-center rounded-md bg-primary-subtle px-4 text-xs font-semibold text-on-primary-subtle transition-colors hover:bg-primary hover:text-on-primary sm:text-sm"
                >
                  {t("pages.profile.edit")}
                </Link>
                {ownSeller ? (
                  <Link
                    href={`/seller/${ownSeller.sellerId}`}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary-subtle px-4 text-xs font-semibold text-on-primary-subtle transition-colors hover:bg-primary hover:text-on-primary sm:text-sm"
                  >
                    <Store aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                    <span>{t("pages.link.sellerHub")}</span>
                  </Link>
                ) : (
                  <Link
                    href="/create"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary-subtle px-4 text-xs font-semibold text-on-primary-subtle transition-colors hover:bg-primary hover:text-on-primary sm:text-sm"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    <span>{t("pages.profile.newPost")}</span>
                  </Link>
                )}
              </>
            )}
          </div>

          {/* Instagram-style Quick "+" Highlight Circle for own profile */}
          {isOwn && (
            <div className="mt-5 flex items-center gap-4">
              <Link href="/create" className="group flex flex-col items-center gap-1.5">
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-border-strong bg-bg-subtle/50 text-text-muted transition-colors group-hover:border-text group-hover:text-text">
                  <Plus aria-hidden="true" className="h-6 w-6" strokeWidth={1.6} />
                </span>
                <span className="text-[11px] font-medium text-text-muted">{t("pages.profile.new")}</span>
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Clean Instagram Full-Width Icon Tab Bar: Posts | Reels | Reviews | Saved */}
      <nav aria-label={t("pages.profile.sections")} className="mt-5 overflow-hidden bg-surface shadow-sm sm:rounded-lg">
        <div className={`grid ${isOwn ? "grid-cols-4" : "grid-cols-3"} sm:flex sm:justify-around`}>
          <Link
            aria-current={tab === "posts" ? "page" : undefined}
            href={`/u/${profile.handle}`}
            className={`inline-flex h-14 items-center justify-center gap-2 border-b-2 text-[0.9rem] font-semibold transition-colors ${tab === "posts" ? "border-primary text-link" : "border-transparent text-text-muted hover:text-link"}`}
          >
            <Grid3X3 aria-hidden="true" className="h-5 w-5 sm:h-4 sm:w-4" strokeWidth={tab === "posts" ? 2.2 : 1.75} />
            <span className="hidden sm:inline">{t("pages.profile.posts")}</span>
          </Link>
          <Link
            aria-current={tab === "reels" ? "page" : undefined}
            href={`/u/${profile.handle}?tab=reels`}
            className={`inline-flex h-14 items-center justify-center gap-2 border-b-2 text-[0.9rem] font-semibold transition-colors ${tab === "reels" ? "border-primary text-link" : "border-transparent text-text-muted hover:text-link"}`}
          >
            <Film aria-hidden="true" className="h-5 w-5 sm:h-4 sm:w-4" strokeWidth={tab === "reels" ? 2.2 : 1.75} />
            <span className="hidden sm:inline">{t("pages.profile.reels")}</span>
          </Link>
          <Link
            aria-current={tab === "reviews" ? "page" : undefined}
            href={`/u/${profile.handle}?tab=reviews`}
            className={`inline-flex h-14 items-center justify-center gap-2 border-b-2 text-[0.9rem] font-semibold transition-colors ${tab === "reviews" ? "border-primary text-link" : "border-transparent text-text-muted hover:text-link"}`}
          >
            <Star aria-hidden="true" className="h-5 w-5 sm:h-4 sm:w-4" strokeWidth={tab === "reviews" ? 2.2 : 1.75} />
            <span className="hidden sm:inline">{t("pages.search.tab.reviews")}</span>
          </Link>
          {isOwn && (
            <Link
              href="/bookmarks"
              className="inline-flex h-14 items-center justify-center gap-2 border-b-2 border-transparent text-[0.9rem] font-semibold text-text-muted transition-colors hover:text-link"
            >
              <Bookmark aria-hidden="true" className="h-5 w-5 sm:h-4 sm:w-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">{t("pages.bookmarks.metaTitle")}</span>
            </Link>
          )}
        </div>
      </nav>

      {/* Section 1 & 2: Standalone Photos & Reels Grid */}
      {tab === "posts" || tab === "reels" ? (
        <section aria-label={tab === "reels" ? t("pages.profile.reels") : t("pages.profile.posts")} className="mt-1 px-0 sm:mt-4">
          <h2 className="sr-only">{tab === "reels" ? t("pages.profile.reels") : t("pages.profile.posts")}</h2>
          {posts.items.length === 0 ? (
            /* Exact Instagram Minimal Empty State (clean circular camera icon, no heavy grey box) */
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <span className="apx-tile apx-tile-purple h-16 w-16 rounded-2xl">
                {tab === "reels" ? (
                  <Film aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                ) : (
                  <Camera aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                )}
              </span>
              <h3 className="mt-4 text-xl font-bold tracking-tight text-text">
                {tab === "reels" ? t("pages.profile.shareReels") : t("pages.profile.sharePhotos")}
              </h3>
              <p className="mt-1.5 max-w-xs text-sm text-text-muted">
                {isOwn
                  ? (tab === "reels" ? t("pages.profile.ownEmptyReels") : t("pages.profile.ownEmptyPhotos"))
                  : t(tab === "reels" ? "pages.profile.otherEmptyReels" : "pages.profile.otherEmptyPosts", { handle: profile.handle })}
              </p>
              {isOwn && (
                <Link
                  href={tab === "reels" ? "/create?mode=REEL" : "/create?mode=PHOTO"}
                  className="mt-4 text-sm font-semibold text-link hover:underline"
                >
                  {tab === "reels" ? t("pages.profile.firstReel") : t("pages.profile.firstPhoto")}
                </Link>
              )}
            </div>
          ) : (
            <ul className="grid grid-cols-3 gap-1 sm:gap-3">
              {posts.items.map((p: UserPostItem) => {
                const isVideo = p.kind === "REEL";
                const thumbUrl = resolveThumbUrl(cloudName, p.mediaKey, isVideo);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/p/${p.id}`}
                      className={`group relative block overflow-hidden rounded-sm bg-bg sm:rounded-md ${tab === "reels" ? "aspect-[9/16]" : "aspect-square"}`}
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={p.caption || t(isVideo ? "pages.profile.reelAlt" : "pages.post.photoAlt", { name: profile.displayName })}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-text-muted">
                          {p.caption || t("pages.post.title")}
                        </div>
                      )}
                      {isVideo && (
                        <span className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-text backdrop-blur-xs">
                          <Film aria-hidden="true" className="h-3 w-3 text-link" />
                          <span className="hidden sm:inline">{t("pages.post.reel")}</span>
                        </span>
                      )}
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg-inverse/55 px-2 text-on-primary opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none">
                        <div className="flex items-center gap-4 text-xs font-bold tabular-nums sm:text-sm">
                          <span className="inline-flex items-center gap-1">
                            <Heart aria-hidden="true" className="h-4 w-4 fill-current" />
                            {p.likesCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle aria-hidden="true" className="h-4 w-4 fill-current" />
                            {p.commentsCount}
                          </span>
                        </div>
                        {p.caption && <p className="line-clamp-1 max-w-full text-[11px] text-on-primary/90">{p.caption}</p>}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        /* Section 3: Dedicated Product Reviews Section */
        <section aria-label={t("profile.reviews")} className="mt-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text">{t("pages.profile.productReviews")} ({profile.counts.reviews})</h2>
            <div className="flex items-center gap-2 text-xs">
              <Link
                href={`/u/${profile.handle}?tab=reviews`}
                className={`rounded-full border px-3 py-1 font-medium transition-colors ${sp.verified !== "1" && sp.sort !== "helpful" ? "border-primary bg-primary text-on-primary shadow-glow" : "border-surface bg-surface text-text-muted hover:border-primary hover:bg-primary hover:text-on-primary"}`}
              >
                {t("pages.search.tab.all")}
              </Link>
              <Link
                href={`/u/${profile.handle}?tab=reviews&verified=1`}
                className={`rounded-full border px-3 py-1 font-medium transition-colors ${sp.verified === "1" ? "border-primary bg-primary text-on-primary shadow-glow" : "border-surface bg-surface text-text-muted hover:border-primary hover:bg-primary hover:text-on-primary"}`}
              >
                {t("pages.sellerHub.verified")}
              </Link>
              <Link
                href={`/u/${profile.handle}?tab=reviews&sort=helpful`}
                className={`rounded-full border px-3 py-1 font-medium transition-colors ${sp.sort === "helpful" && sp.verified !== "1" ? "border-primary bg-primary text-on-primary shadow-glow" : "border-surface bg-surface text-text-muted hover:border-primary hover:bg-primary hover:text-on-primary"}`}
              >
                {t("pages.profile.mostHelpful")}
              </Link>
            </div>
          </div>

          {reviews.items.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                level={3}
                title={t("profile.noReviews")}
                action={
                  isOwn ? (
                    <Link href="/create" className="inline-flex min-h-target items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">
                      {t("product.writeReview")}
                    </Link>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {reviews.items.map((r) => {
                const m = r.media;
                const isVideo = m?.kind === "VIDEO" && !!m.videoKey;
                const mediaKey = isVideo ? m!.videoKey! : (m?.thumbKey || m?.mediumKey || null);
                const thumbUrl = mediaKey ? resolveThumbUrl(cloudName, mediaKey, isVideo) : null;
                return (
                  <li key={r.id}>
                    <Link
                      href={`/products/${r.product.slug}#rv-${r.id}`}
                      className="group flex h-full gap-3 overflow-hidden rounded-lg bg-surface p-3.5 shadow-sm transition-all hover:border-primary hover:shadow-md motion-reduce:transition-none"
                    >
                      {thumbUrl && (
                        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-bg-subtle">
                          <img src={thumbUrl} alt={r.title} loading="lazy" className="h-full w-full object-cover" />
                          {isVideo && (
                            <span className="absolute end-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-surface/90 text-link">
                              <Film aria-hidden="true" className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-bold tabular-nums text-text">
                            <Star aria-hidden="true" className="h-3 w-3 fill-current text-star" />
                            {r.rating}.0
                          </span>
                          {r.verified && (
                            <>
                              <span className="hidden sm:inline-flex"><Badge variant="verified">{t("profile.verified")}</Badge></span>
                              <BadgeCheck aria-label={t("profile.verified")} className="h-4 w-4 text-success sm:hidden" />
                            </>
                          )}
                        </div>
                        <h3 className="mt-1.5 line-clamp-1 text-sm font-semibold text-text group-hover:text-link">{r.title}</h3>
                        <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">{r.body}</p>
                        <p className="mt-2 truncate text-[11px] font-medium text-text-muted">{r.product.name}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
