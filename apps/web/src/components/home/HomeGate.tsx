import Link from "next/link";
import type { ReactNode } from "react";
import { Bookmark, MessageSquareText, ShieldCheck, Store } from "lucide-react";
import { t as enT } from "@/i18n/en";
import type { T } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { db } from "@/server/db";
import { listCategoryCounts } from "@/server/home-stats";
import { listSuggestedCreators } from "@/server/home";
import { listProducts } from "@/server/products";
import { getImageResolver } from "@/server/storage";
import { Stars } from "../Stars";
import { Avatar } from "../ui/Avatar";
import { PostFollowButton } from "./PostFollowButton";
import { SocialFeed, type FeedFilter } from "./SocialFeed";
import { cached } from "@/server/ttl-cache";

/** Signed-out hero: says what the platform is and offers sign-up, above the public feed (no login wall). */
async function GuestHero() {
  const t = await getT();
  return (
    <section aria-labelledby="home-h1" className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-link">{t("app.name")}</p>
      <h1 id="home-h1" className="mt-1 text-[1.6rem] font-bold leading-tight text-text sm:text-[1.9rem]">
        <span className="sr-only">{t("app.name")}: </span>{t("home.hero.title.pre")} <span className="text-link">{t("home.hero.title.accent")}</span>
      </h1>
      <p className="mt-2 max-w-reading text-[0.95rem] text-text-muted">{t("home.tagline")} {t("home.sub")}</p>
      <ul className="mt-4 grid gap-2 text-sm text-text sm:grid-cols-3">
        {[
          [ShieldCheck, t("home.guest.point1")],
          [MessageSquareText, t("home.guest.point2")],
          [Store, t("home.guest.point3")],
        ].map(([Icon, text]) => {
          const I = Icon as typeof ShieldCheck;
          return (
            <li key={text as string} className="flex items-start gap-2 rounded-md bg-bg px-3 py-2.5">
              <I aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-link" strokeWidth={2} />
              <span>{text as string}</span>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link href="/register" className="apx-btn apx-btn-pill">{t("login.createAccount")}</Link>
        <Link href="/login" className="apx-btn-soft min-h-10 px-5 text-sm">{t("nav.signIn")}</Link>
        <Link href="/shop" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-link hover:underline">{t("home.guest.browse")}</Link>
      </div>
    </section>
  );
}

/**
 * Loading placeholder for `/` (kept neutral so neither guests nor members see the wrong screen while the session resolves).
 * Stays synchronous (it is a Suspense fallback); pass `t` from the page to translate it, English otherwise.
 */
export function HomeSkeleton({ t = enT }: { t?: T } = {}) {
  return (
    <div className="mx-auto max-w-[680px] space-y-4 px-3 py-4 sm:px-4 md:py-8">
      <h1 id="home-h1" className="sr-only">{t("app.name")}: {t("home.hero.title.pre")} {t("home.hero.title.accent")}</h1>
      <div aria-hidden="true" className="h-40 rounded-lg bg-surface shadow-sm" />
      <div aria-hidden="true" className="h-72 rounded-lg bg-surface shadow-sm" />
    </div>
  );
}

const widget = "rounded-lg bg-surface p-5 shadow-sm";
const widgetTitle = "text-[1.05rem] font-bold text-text";

/**
 * Auth-aware root content: signed-out visitors see the split auth landing;
 * signed-in users get the ApexFans feed layout (center feed + right discovery sidebar). Primary navigation lives in the app sidebar.
 */
export async function HomeGate({ searchParams }: { searchParams?: Promise<{ feed?: string; before?: string }> }) {
  const t = await getT();
  const { auth } = await import("@/server/auth");
  const session = await auth().catch(() => null);
  const sp = searchParams ? await searchParams : {};
  const beforeMs = Number(sp.before);
  const before = Number.isFinite(beforeMs) && beforeMs > 0 ? beforeMs : undefined;
  if (!session?.user?.id) {
    const guestFeed: FeedFilter = sp.feed === "media" || sp.feed === "reviews" ? sp.feed : "all";
    const [categories, trendingRes] = await Promise.all([
      cached("home:categories", 60_000, () => listCategoryCounts(db, 8)),
      cached("home:trending", 60_000, () => listProducts(db, { page: 1, pageSize: 4, sort: "top" }, getImageResolver())).catch(() => ({ items: [] })),
    ]);
    return (
      <div className="mx-auto max-w-[1180px] px-3 py-4 sm:px-4 md:px-6 md:py-8 lg:px-8">
        <div className="grid items-start justify-center gap-7 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="mx-auto w-full min-w-0 max-w-[680px] space-y-5 xl:max-w-none">
            {/* The hero is the one place that asks a guest to join; the sidebar keeps a single "Sign in" and the scroll wall
                covers deeper pages, so no second sign-up card here. Narrow screens get the trending list the right rail shows on xl. */}
            <GuestHero />
            {/* Guests can read the public feed (published posts and reviews only); every action opens the sign-in wall. */}
            <SocialFeed filter={guestFeed} before={before} />
            <div className="xl:hidden">
              <TrendingWidget trending={trendingRes.items} />
            </div>
          </div>
          <aside aria-label={t("home.discover")} className="sticky top-24 hidden space-y-6 xl:block">
            <TopicsWidget categories={categories} />
            <TrendingWidget trending={trendingRes.items} />
          </aside>
        </div>
      </div>
    );
  }

  const viewerId = session.user.id;
  const feed: FeedFilter =
    sp.feed === "following" || sp.feed === "media" || sp.feed === "reviews" ? sp.feed : "all";

  const [viewerRow, myFollows, savedCount, categories, sellerMembership, trendingRes] = await Promise.all([
    db.user.findUnique({ where: { id: viewerId }, select: { handle: true, displayName: true } }).catch(() => null),
    db.follow.findMany({ where: { followerId: viewerId, targetType: "USER" }, select: { followedUserId: true } }).catch(() => []),
    db.socialPostBookmark.count({ where: { userId: viewerId } }).catch(() => 0),
    cached("home:categories", 60_000, () => listCategoryCounts(db, 8)),
    db.sellerMember.findFirst({ where: { userId: viewerId }, select: { sellerId: true } }).catch(() => null),
    cached("home:trending", 60_000, () => listProducts(db, { page: 1, pageSize: 4, sort: "top" }, getImageResolver())).catch(() => ({ items: [] })),
  ]);
  const trending = trendingRes.items;

  const followedIds = myFollows.map((f) => f.followedUserId).filter((id): id is string => !!id);
  const suggestedCreators = await listSuggestedCreators(db, viewerId, followedIds);

  const viewerName = viewerRow?.displayName ?? session.user.name ?? "Me";

  return (
    <div className="mx-auto max-w-[1180px] px-3 py-4 sm:px-4 md:px-6 md:py-8 lg:px-8">
      <h1 id="home-h1" className="sr-only">
        {t("app.name")}: {t("home.hero.title.pre")} {t("home.hero.title.accent")}
      </h1>

      <div className="grid items-start justify-center gap-7 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* Center feed */}
        <div className="mx-auto w-full min-w-0 max-w-[680px] xl:max-w-none">
          <SocialFeed viewerId={viewerId} viewerName={viewerName} filter={feed} followedIds={followedIds} before={before} />
        </div>

        {/* Right discovery sidebar (ApexFans: Suggested Creators, topics, subscriptions-style widgets) */}
        <aside aria-label={t("home.discover")} className="sticky top-24 hidden space-y-6 xl:block">
          <section className={widget}>
            <div className="flex items-center justify-between">
              <h2 className={widgetTitle}>{t("home.suggested")}</h2>
              <Link href="/search" className="text-[0.85rem] font-semibold text-link underline underline-offset-4 hover:text-primary-hover">{t("home.seeAll")}</Link>
            </div>
            {suggestedCreators.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">{t("home.suggested.none")}</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {suggestedCreators.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2.5">
                    <Link href={`/u/${c.handle}`} className="flex min-w-0 items-center gap-3">
                      <Avatar name={c.displayName} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-[0.9rem] font-semibold text-text hover:text-link">{c.displayName}</p>
                        <p className="truncate text-xs text-text-muted">
                          @{c.handle} · {t("home.suggested.posts", { count: c._count.socialPosts })}
                        </p>
                      </div>
                    </Link>
                    <PostFollowButton authorId={c.id} initialFollowId={null} signedIn />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <TopicsWidget categories={categories} />

          <TrendingWidget trending={trending}>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4">
              <Link href="/bookmarks" className="apx-widget-row flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold">
                <Bookmark aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />{t("shell.nav.saved")} <span className="tabular-nums">{savedCount}</span>
              </Link>
              <Link href={sellerMembership ? `/seller/${sellerMembership.sellerId}` : "/sellers/new"} className="apx-widget-row flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold">
                <Store aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />{sellerMembership ? t("shell.nav.seller") : t("home.sellHere")}
              </Link>
            </div>
          </TrendingWidget>
        </aside>
      </div>
    </div>
  );
}

type CategoryCount = Awaited<ReturnType<typeof listCategoryCounts>>[number];
type TrendingProduct = Awaited<ReturnType<typeof listProducts>>["items"][number];

async function TopicsWidget({ categories }: { categories: CategoryCount[] }) {
  const t = await getT();
  return (
    <>
      {categories.length > 0 && (
        <section className={widget}>
          <h2 className={widgetTitle}>{t("home.topics")}</h2>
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
    </>
  );
}

async function TrendingWidget({ trending, children }: { trending: TrendingProduct[]; children?: ReactNode }) {
  const t = await getT();
  return (
    <section className={widget}>
      <div className="flex items-center justify-between">
        <h2 className={widgetTitle}>{t("home.trendingProducts")}</h2>
        <Link href="/products?sort=top" className="text-[0.85rem] font-semibold text-link underline underline-offset-4 hover:text-primary-hover">{t("shell.nav.shop")}</Link>
      </div>
      {trending.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">{t("home.trendingProducts.empty")}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {trending.map((p) => (
            <li key={p.id}>
              <Link href={`/products/${p.slug}`} className="group flex items-center gap-3 rounded-md">
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-primary-subtle">
                  {p.primaryImage ? (
                    <img src={p.primaryImage.url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  ) : (
                    <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-lg font-bold text-on-primary-subtle">{p.name.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9rem] font-semibold text-text group-hover:text-link">{p.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted">
                    {p.ratingCount > 0 ? <><Stars value={Number(p.ratingAverage)} /><span>({p.reviewCount})</span></> : t("products.noRatings")}
                  </span>
                  {p.priceLabel && <span className="mt-0.5 block text-sm font-bold tabular-nums text-text">{p.priceLabel}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}
