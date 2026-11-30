import Link from "next/link";
import { Bookmark, Scale, Store } from "lucide-react";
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
        <h2 className="text-[2rem] font-bold leading-tight text-text">{t("login.title")}</h2>
        <p className="mt-1.5 text-sm text-text-muted">
          {t("login.newHere")}{" "}
          <Link href="/register" className="font-semibold text-link hover:underline">
            {t("login.createAccount")}
          </Link>
        </p>
        <LoginForm callbackUrl="/" hideFooterLink />
      </div>
    </AuthSplitLayout>
  );
}

const widget = "rounded-lg bg-surface p-5 shadow-sm";
const widgetTitle = "text-[1.05rem] font-bold text-text";

/**
 * Auth-aware root content: signed-out visitors see the split auth landing;
 * signed-in users get the ApexFans feed layout (center feed + right discovery sidebar). Primary navigation lives in the app sidebar.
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

  const [viewerRow, myFollows, savedCount, categories, sellerMembership] = await Promise.all([
    db.user.findUnique({ where: { id: viewerId }, select: { handle: true, displayName: true } }).catch(() => null),
    db.follow.findMany({ where: { followerId: viewerId, targetType: "USER" }, select: { followedUserId: true } }).catch(() => []),
    db.socialPostBookmark.count({ where: { userId: viewerId } }).catch(() => 0),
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

  const viewerName = viewerRow?.displayName ?? session.user.name ?? "Me";

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <h1 id="home-h1" className="sr-only">
        {t("app.name")}: {t("home.hero.title.pre")} {t("home.hero.title.accent")}
      </h1>

      <div className="grid items-start justify-center gap-7 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* Center feed */}
        <div className="mx-auto w-full min-w-0 max-w-[680px] xl:max-w-none">
          <SocialFeed viewerId={viewerId} viewerName={viewerName} filter={feed} followedIds={followedIds} />
        </div>

        {/* Right discovery sidebar (ApexFans: Suggested Creators, topics, subscriptions-style widgets) */}
        <aside aria-label="Discover" className="sticky top-24 hidden space-y-6 xl:block">
          <section className={widget}>
            <div className="flex items-center justify-between">
              <h2 className={widgetTitle}>Suggested Creators</h2>
              <Link href="/search" className="text-[0.85rem] font-semibold text-link underline underline-offset-4 hover:text-primary-hover">See All</Link>
            </div>
            {suggestedCreators.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">You&apos;re following everyone active right now.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {suggestedCreators.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2.5">
                    <Link href={`/u/${c.handle}`} className="flex min-w-0 items-center gap-3">
                      <Avatar name={c.displayName} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-[0.9rem] font-semibold text-text hover:text-link">{c.displayName}</p>
                        <p className="truncate text-xs text-text-muted">
                          @{c.handle} · {c._count.socialPosts} posts
                        </p>
                      </div>
                    </Link>
                    <PostFollowButton authorId={c.id} initialFollowId={null} signedIn />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {categories.length > 0 && (
            <section className={widget}>
              <h2 className={widgetTitle}>Trending Topics</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/products?category=${encodeURIComponent(cat.slug)}`}
                    className="rounded-full bg-bg px-3.5 py-1 text-[0.8rem] font-semibold text-text-muted transition-colors hover:bg-primary hover:text-on-primary"
                  >
                    #{cat.name}
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className={widget}>
            <h2 className={widgetTitle}>Quick Access</h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link href="/bookmarks" className="apx-widget-row flex items-center justify-between px-4 py-2.5 text-[0.85rem] font-semibold transition-transform hover:-translate-y-0.5 motion-reduce:transition-none">
                  <span className="inline-flex items-center gap-2"><Bookmark aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />Saved posts</span>
                  <span className="tabular-nums">{savedCount}</span>
                </Link>
              </li>
              <li>
                <Link href="/compare" className="apx-widget-row flex items-center justify-between px-4 py-2.5 text-[0.85rem] font-semibold transition-transform hover:-translate-y-0.5 motion-reduce:transition-none">
                  <span className="inline-flex items-center gap-2"><Scale aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />Compare products</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
              <li>
                <Link href={sellerMembership ? `/seller/${sellerMembership.sellerId}` : "/sellers/new"} className="apx-widget-row flex items-center justify-between px-4 py-2.5 text-[0.85rem] font-semibold transition-transform hover:-translate-y-0.5 motion-reduce:transition-none">
                  <span className="inline-flex items-center gap-2"><Store aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{sellerMembership ? "Seller Hub" : "Become a Seller"}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
