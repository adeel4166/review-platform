import Link from "next/link";
import { Bell, Bookmark, Compass, Home as HomeIcon, PlusSquare, Scale, Settings, Store, User } from "lucide-react";
import { t } from "@/i18n/en";
import { db } from "@/server/db";
import { listCategoryCounts } from "@/server/home-stats";
import { AuthSplitLayout } from "../AuthSplitLayout";
import { LoginForm } from "../AuthForm";
import { Avatar } from "../ui/Avatar";
import { PostFollowButton } from "./PostFollowButton";
import { SocialFeed, type FeedFilter } from "./SocialFeed";

/**
 * ApexFans-inspired full-height split-screen landing view (shown to signed-out visitors on `/`).
 * Preserves the semantic `<h1>` contract ("Review Platform: Reviews you can actually trust").
 */
export function LandingAuthGate() {
  return (
    <AuthSplitLayout
      imageSrc="/images/auth-login.jpg"
      imageAlt="Review Platform social community"
      accentLine="Review Platform,"
      headlineLines={["Social Network,", "Verified Reviewers"]}
      subline={`${t("home.tagline")} ${t("home.sub")}`}
    >
      <div>
        <h1 id="home-h1" className="sr-only">
          {t("app.name")}: {t("home.hero.title.pre")} {t("home.hero.title.accent")}
        </h1>
        <h2 className="text-2xl font-bold tracking-tight text-text">{t("login.title")}</h2>
        <p className="mt-1.5 text-sm text-text-muted">
          {t("login.newHere")}{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            {t("login.createAccount")}
          </Link>
        </p>
        <LoginForm callbackUrl="/" hideFooterLink />
      </div>
    </AuthSplitLayout>
  );
}

const railLink = "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-text-muted transition-colors hover:bg-surface hover:text-text motion-reduce:transition-none";

/**
 * Auth-aware root content: signed-out visitors see the minimal auth landing;
 * signed-in users get the ApexFans-inspired 3-column social layout (Left Rail · Center Feed · Discovery Sidebar).
 */
export async function HomeGate({ searchParams }: { searchParams?: Promise<{ feed?: string }> }) {
  const { auth } = await import("@/server/auth");
  const session = await auth().catch(() => null);
  if (!session?.user?.id) {
    return <LandingAuthGate />;
  }

  const viewerId = session.user.id;
  const sp = searchParams ? await searchParams : {};
  const feed: FeedFilter =
    sp.feed === "following" || sp.feed === "media" || sp.feed === "reviews" ? sp.feed : "all";

  const [viewerRow, myFollows, savedCount, unreadCount, categories, sellerMembership] = await Promise.all([
    db.user.findUnique({ where: { id: viewerId }, select: { handle: true, displayName: true } }).catch(() => null),
    db.follow.findMany({ where: { followerId: viewerId, targetType: "USER" }, select: { followedUserId: true } }).catch(() => []),
    db.socialPostBookmark.count({ where: { userId: viewerId } }).catch(() => 0),
    db.notification.count({ where: { recipientId: viewerId, readAt: null } }).catch(() => 0),
    listCategoryCounts(db, 8),
    db.sellerMember.findFirst({ where: { userId: viewerId }, select: { sellerId: true } }).catch(() => null),
  ]);

  const followedIds = myFollows.map((f) => f.followedUserId).filter((id): id is string => !!id);
  const suggestedCreators = await db.user
    .findMany({
      where: { status: "ACTIVE", id: { notIn: [viewerId, ...followedIds] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        handle: true,
        displayName: true,
        _count: { select: { socialPosts: true, reviews: true } },
      },
    })
    .catch(() => []);

  const viewerHandle = viewerRow?.handle ?? null;
  const viewerName = viewerRow?.displayName ?? session.user.name ?? "Me";

  return (
    <div className="mx-auto max-w-[1220px] px-4 py-6 md:px-6 md:py-8">
      <h1 id="home-h1" className="sr-only">
        {t("app.name")}: {t("home.hero.title.pre")} {t("home.hero.title.accent")}
      </h1>

      <div className="grid items-start justify-center gap-6 lg:grid-cols-[220px_minmax(0,600px)] xl:grid-cols-[220px_minmax(0,600px)_290px]">
        {/* Left Sticky Navigation Rail (ApexFans / Instagram Desktop Architecture) */}
        <aside aria-label="Main navigation" className="sticky top-20 hidden space-y-4 lg:block">
          <nav className="space-y-1">
            <Link href="/" className="flex items-center gap-3 rounded-xl bg-surface px-3.5 py-2.5 text-sm font-semibold text-text shadow-xs ring-1 ring-border">
              <HomeIcon aria-hidden="true" className="h-[18px] w-[18px] text-primary" strokeWidth={2} />
              <span>Home Feed</span>
            </Link>
            <Link href="/products" className={railLink}>
              <Compass aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>Explore Products</span>
            </Link>
            <Link href="/bookmarks" className={railLink}>
              <Bookmark aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span className="flex-1">Saved</span>
              {savedCount > 0 && <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold tabular-nums text-text-muted">{savedCount}</span>}
            </Link>
            <Link href="/account/notifications" className={railLink}>
              <Bell aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span className="flex-1">Notifications</span>
              {unreadCount > 0 && <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-on-primary">{unreadCount > 9 ? "9+" : unreadCount}</span>}
            </Link>
            <Link href="/compare" className={railLink}>
              <Scale aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>Compare</span>
            </Link>
            <Link href={viewerHandle ? `/u/${viewerHandle}` : "/account/profile"} className={railLink}>
              <User aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>My Profile</span>
            </Link>
            {sellerMembership && (
              <Link href={`/seller/${sellerMembership.sellerId}`} className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary-subtle/50 px-3.5 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary-subtle">
                <Store aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.85} />
                <span>Seller Hub</span>
              </Link>
            )}
            <Link href="/account/profile" className={railLink}>
              <Settings aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>Settings</span>
            </Link>
          </nav>

          <Link
            href="/create"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
          >
            <PlusSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            <span>New Post</span>
          </Link>
        </aside>

        {/* Center Feed Column */}
        <div className="min-w-0">
          <SocialFeed viewerId={viewerId} viewerName={viewerName} filter={feed} followedIds={followedIds} />
        </div>

        {/* Right Sticky Discovery Sidebar (ApexFans Suggested Creators & Trending Topics) */}
        <aside aria-label="Discover" className="sticky top-20 hidden space-y-5 xl:block">
          {/* Suggested Creators */}
          <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">Suggested creators</h2>
              <Link href="/products" className="text-xs font-semibold text-primary hover:underline">Explore</Link>
            </div>
            {suggestedCreators.length === 0 ? (
              <p className="mt-3 text-xs text-text-muted">You&apos;re following everyone active right now.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {suggestedCreators.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2.5">
                    <Link href={`/u/${c.handle}`} className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={c.displayName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text hover:underline">@{c.handle}</p>
                        <p className="truncate text-[11px] text-text-muted">
                          {c._count.socialPosts} posts · {c._count.reviews} reviews
                        </p>
                      </div>
                    </Link>
                    <PostFollowButton authorId={c.id} initialFollowId={null} signedIn />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Trending Categories */}
          {categories.length > 0 && (
            <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">Trending topics</h2>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/products?category=${encodeURIComponent(cat.slug)}`}
                    className="rounded-full border border-border bg-bg-subtle px-3 py-1 text-xs font-medium text-text transition-colors hover:border-primary hover:text-primary"
                  >
                    #{cat.name}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Quick Bookmarks Card */}
          <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bookmark aria-hidden="true" className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-text">Saved collection</h2>
              </div>
              <span className="text-xs font-bold tabular-nums text-text-muted">{savedCount}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
              Bookmark your favorite photos, reels, and ideas to revisit anytime.
            </p>
            <Link
              href="/bookmarks"
              className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-lg border border-border bg-bg-subtle text-xs font-semibold text-text transition-colors hover:bg-surface"
            >
              Open saved posts
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
