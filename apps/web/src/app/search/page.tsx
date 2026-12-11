import Link from "next/link";
import { pageUser } from "@/server/page-auth";
import { Film, Heart, MessageCircle, Package, Search, Star, Users } from "lucide-react";
import { cloudinaryDeliveryUrl } from "@rp/core";
import { db } from "@/server/db";
import { getT } from "@/i18n/server";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { everyWord, searchTerms } from "@/server/search-terms";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.search.title")} · ${t("app.name")}` };
}

type Tab = "all" | "people" | "posts" | "products" | "reviews";

function resolveThumb(cloud: string, key: string | null | undefined, isVideo: boolean) {
  if (!cloud || !key) return null;
  if (isVideo) return `https://res.cloudinary.com/${cloud}/video/upload/c_fill,w_480,h_480,q_auto:good,f_jpg,so_1/${key.replace(/\.\w+$/, ".jpg")}`;
  return cloudinaryDeliveryUrl(cloud, key);
}

/** Dedicated Instagram-style Universal Search Results Page (/search?q=...&tab=...). */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>;
}) {
  const t = await getT();
  const sp = await searchParams;
  await pageUser(sp.q ? `/search?q=${encodeURIComponent(sp.q)}` : "/search"); // members only
  const q = (sp.q ?? "").trim().slice(0, 100);
  const st = searchTerms(q);
  const rawTab = (sp.tab ?? "all").toLowerCase();
  const tab: Tab = rawTab === "people" || rawTab === "posts" || rawTab === "products" || rawTab === "reviews" ? rawTab : "all";
  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? (process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "") : "";

  const wantPeople = !!q && (tab === "all" || tab === "people");
  const wantPosts = !!q && (tab === "all" || tab === "posts");
  const wantProducts = !!q && (tab === "all" || tab === "products");
  const wantReviews = !!q && (tab === "all" || tab === "reviews");

  const [people, posts, products, reviews] = await Promise.all([
    wantPeople
      ? db.user.findMany({
          where: { status: "ACTIVE", OR: [{ handle: { contains: st.handle || st.text } }, { displayName: { contains: st.text } }] },
          take: tab === "all" ? 6 : 24,
          select: { id: true, handle: true, displayName: true, bio: true, avatarKey: true, _count: { select: { socialPosts: { where: { status: "PUBLISHED" } }, reviews: { where: { status: "PUBLISHED" } } } } /* QA: only public content, same as the profile */ },
        })
      : Promise.resolve([]),
    wantPosts
      ? db.socialPost.findMany({
          where: {
            status: "PUBLISHED",
            author: { status: "ACTIVE" },
            OR: [{ caption: { contains: st.text } }, { author: { handle: { contains: st.handle || st.text } } }, { author: { displayName: { contains: st.text } } }],
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: tab === "all" ? 9 : 30,
          select: { id: true, kind: true, caption: true, mediaKey: true, likesCount: true, commentsCount: true, author: { select: { handle: true } } },
        })
      : Promise.resolve([]),
    wantProducts
      ? db.product.findMany({
          where: { status: "ACTIVE", ...everyWord(st.words, (w) => [{ name: { contains: w } }, { brandName: { contains: w } }, { category: { name: { contains: w } } }]) },
          orderBy: [{ reviewCount: "desc" }, { id: "desc" }],
          take: tab === "all" ? 6 : 24,
          select: { id: true, slug: true, name: true, brandName: true, ratingAverage: true, reviewCount: true, category: { select: { name: true } } },
        })
      : Promise.resolve([]),
    wantReviews
      ? db.review.findMany({
          where: { status: "PUBLISHED", OR: [{ title: { contains: st.text } }, { body: { contains: st.text } }] },
          orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
          take: tab === "all" ? 6 : 24,
          select: { id: true, title: true, body: true, rating: true, author: { select: { handle: true } }, product: { select: { slug: true, name: true } } },
        })
      : Promise.resolve([]),
  ]);

  const total = people.length + posts.length + products.length + reviews.length;

  return (
    <main className="mx-auto max-w-[920px] px-4 py-6 md:px-6 md:py-10">
      {/* Search Bar */}
      <form role="search" action="/search" className="relative">
        <label htmlFor="search-page-q" className="sr-only">{t("pages.search.title")}</label>
        <Search aria-hidden="true" className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" />
        <input
          id="search-page-q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder={t("pages.search.placeholder")}
          className="h-12 w-full rounded-lg bg-surface pe-24 ps-12 text-sm text-text shadow-sm placeholder:text-text-muted focus:border-border-strong focus:outline-hidden focus:ring-2 focus:ring-focus"
        />
        {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
        <button
          type="submit"
          className="absolute end-2 top-1/2 -translate-y-1/2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-hover"
        >
          {t("pages.search.title")}
        </button>
      </form>

      {/* Instagram-style Category Tabs */}
      <nav aria-label={t("pages.search.tabsLabel")} className="apx-strip apx-fade-end mt-4 flex items-center gap-2 overflow-x-auto">
        {(
          [
            { id: "all", label: t("pages.search.tab.all") },
            { id: "people", label: t("pages.search.tab.people") },
            { id: "posts", label: t("pages.search.tab.posts") },
            { id: "products", label: t("pages.search.tab.products") },
            { id: "reviews", label: t("pages.search.tab.reviews") },
          ] as const
        ).map((item) => (
          <Link
            key={item.id}
            href={`/search?q=${encodeURIComponent(q)}${item.id !== "all" ? `&tab=${item.id}` : ""}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-1 text-[0.85rem] font-semibold transition-colors ${
              tab === item.id
                ? "border-primary bg-primary text-on-primary shadow-glow"
                : "border-surface bg-surface text-text-muted hover:border-primary hover:bg-primary hover:text-on-primary"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Results */}
      {!q ? (
        <div className="mt-8">
          <EmptyState
            level={2}
            title={t("pages.search.empty.title")}
            description={t("pages.search.empty.body")}
          />
        </div>
      ) : total === 0 ? (
        <div className="mt-8">
          <EmptyState
            level={2}
            title={t("pages.search.none.title", { q })}
            description={t("pages.search.none.body")}
          />
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {/* Accounts Section */}
          {people.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                <Users aria-hidden="true" className="h-4 w-4" />
                {t("pages.search.tab.people")}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {people.map((u) => (
                  <li key={u.id}>
                    <Link
                      href={`/u/${u.handle}`}
                      className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3.5 transition-all hover:border-primary hover:shadow-xs"
                    >
                      <Avatar name={u.displayName} src={resolveThumb(cloud, u.avatarKey, false)} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-text">@{u.handle}</p>
                        <p className="truncate text-xs text-text-muted">{u.displayName}</p>
                        <p className="mt-0.5 text-[11px] text-text-muted">
                          {t("pages.search.personCounts", { posts: u._count.socialPosts, reviews: u._count.reviews })}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Posts & Reels 3-Col Grid */}
          {posts.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                <Film aria-hidden="true" className="h-4 w-4" />
                {t("pages.search.tab.posts")}
              </h2>
              <ul className="grid grid-cols-3 gap-1.5 sm:gap-3">
                {posts.map((p) => {
                  const isVideo = p.kind === "REEL";
                  const thumb = resolveThumb(cloud, p.mediaKey, isVideo);
                  return (
                    <li key={p.id}>
                      <Link
                        href={`/p/${p.id}`}
                        className="group relative block aspect-square overflow-hidden rounded-md border border-border bg-bg-subtle sm:rounded-xl"
                      >
                        {thumb && (
                          <img src={thumb} alt={p.caption || t("pages.post.title")} loading="lazy" className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                        )}
                        {isVideo && (
                          <span className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-text">
                            <Film aria-hidden="true" className="h-3 w-3 text-link" />
                            {t("pages.post.reel")}
                          </span>
                        )}
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-bg-inverse/55 px-2 text-on-primary opacity-0 transition-opacity group-hover:opacity-100">
                          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                            <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5 fill-current" />{p.likesCount}</span>
                            <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5 fill-current" />{p.commentsCount}</span>
                          </div>
                          <p className="truncate text-[11px]">@{p.author.handle}</p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Products Section */}
          {products.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                <Package aria-hidden="true" className="h-4 w-4" />
                {t("pages.search.tab.products")}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {products.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/products/${p.slug}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5 transition-all hover:border-primary hover:shadow-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text">{p.name}</p>
                        <p className="truncate text-xs text-text-muted">{p.brandName ? `${p.brandName} · ` : ""}{p.category.name}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-bg-subtle px-2.5 py-1 text-xs font-bold tabular-nums text-text">
                        <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current text-star" />
                        {Number(p.ratingAverage).toFixed(1)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Reviews Section */}
          {reviews.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                <Star aria-hidden="true" className="h-4 w-4" />
                {t("pages.search.tab.reviews")}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {reviews.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/products/${r.product.slug}#rv-${r.id}`}
                      className="block rounded-xl border border-border bg-surface p-3.5 transition-all hover:border-primary hover:shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-text-muted">@{r.author.handle} · {r.product.name}</span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-text">
                          <Star aria-hidden="true" className="h-3 w-3 fill-current text-star" />
                          {r.rating}.0
                        </span>
                      </div>
                      <h3 className="mt-1 line-clamp-1 text-sm font-semibold text-text">{r.title}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">{r.body}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
