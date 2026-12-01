"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, Film, Image as ImageIcon, Package, Search, Star, TrendingUp, Users, X } from "lucide-react";
import { Avatar } from "./ui/Avatar";
import { useT } from "@/i18n/client";

type SearchTab = "all" | "people" | "posts" | "products" | "reviews";

interface SearchPerson {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  postsCount: number;
  reviewsCount: number;
}
interface SearchPost {
  id: string;
  kind: "PHOTO" | "REEL";
  caption: string;
  thumbUrl: string | null;
  likesCount: number;
  commentsCount: number;
  authorHandle: string;
}
interface SearchProduct {
  id: string;
  slug: string;
  name: string;
  brandName: string | null;
  category: string;
  ratingAverage: number;
  reviewCount: number;
}
interface SearchReview {
  id: string;
  title: string;
  rating: number;
  authorHandle: string;
  productSlug: string;
  productName: string;
}
interface SearchPayload {
  q: string;
  suggestedPeople?: SearchPerson[];
  categories?: { slug: string; name: string }[];
  people: SearchPerson[];
  posts: SearchPost[];
  products: SearchProduct[];
  reviews: SearchReview[];
}

const RECENT_KEY = "rp_recent_searches_v1";

function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecent(term: string): string[] {
  const clean = term.trim();
  if (!clean) return loadRecents();
  const next = [clean, ...loadRecents().filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/**
 * Premium Instagram-style Universal Live Search Modal (Ctrl/Cmd+K or Header Search icon).
 * Searches Accounts, Posts & Reels, Products, and Reviews in real time with recent history & category tabs.
 */
export default function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<SearchTab>("all");
  const [recents, setRecents] = useState<string[]>([]);
  const [data, setData] = useState<SearchPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRecents(loadRecents());
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onOpenChange(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const delay = query.trim() ? 160 : 0;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}&tab=${tab}`, {
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (res.ok) setData((await res.json()) as SearchPayload);
      } catch {
        // ignore abort/network
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, query, tab]);

  if (!open) return null;

  function go(href: string, term?: string) {
    if (term) setRecents(saveRecent(term));
    onOpenChange(false);
    router.push(href);
  }

  function removeRecent(term: string) {
    const next = recents.filter((r) => r !== term);
    setRecents(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }

  function clearRecents() {
    setRecents([]);
    try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    go(`/search?q=${encodeURIComponent(q)}${tab !== "all" ? `&tab=${tab}` : ""}`, q);
  }

  const trimmed = query.trim();
  const hasResults = !!data && (data.people.length + data.posts.length + data.products.length + data.reviews.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("palette.live.dialog", { name: t("app.name") })}
      className="fixed inset-0 z-50 flex items-start justify-center bg-bg-inverse/45 px-3 pt-16 backdrop-blur-xs sm:pt-20"
      onClick={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Sleek Search Input Bar (no harsh browser focus box) */}
        <form onSubmit={onSubmit} className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" strokeWidth={1.8} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("palette.live.placeholder")}
            maxLength={100}
            className="min-w-0 flex-1 bg-transparent text-sm text-text placeholder:text-text-muted focus:outline-hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(""); inputRef.current?.focus(); }}
              aria-label={t("palette.live.clear")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-bg-subtle text-text-muted transition-colors hover:text-text"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={t("palette.close")}
            className="rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-text-muted transition-colors hover:bg-bg-subtle hover:text-text"
          >
            Esc
          </button>
        </form>

        {/* Instagram-style Category Filter Pills */}
        <div className="apx-strip flex items-center gap-1.5 overflow-x-auto border-b border-border bg-bg-subtle/50 px-4 py-2">
          {(
            [
              { id: "all", label: t("palette.live.tab.all") },
              { id: "people", label: t("palette.live.tab.people") },
              { id: "posts", label: t("palette.live.tab.posts") },
              { id: "products", label: t("palette.live.tab.products") },
              { id: "reviews", label: t("palette.live.tab.reviews") },
            ] as const
          ).map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                tab === tb.id
                  ? "bg-primary text-on-primary"
                  : "bg-bg text-text-muted hover:bg-primary-subtle hover:text-link"
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        {/* Live Results / Discovery Body */}
        <div className="max-h-[62vh] overflow-y-auto p-3">
          {!trimmed ? (
            <div className="space-y-4">
              {/* Recent Searches */}
              {recents.length > 0 && (
                <section>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                      {t("palette.live.recent")}
                    </h2>
                    <button type="button" onClick={clearRecents} className="text-xs font-semibold text-link hover:underline">
                      {t("palette.live.clearAll")}
                    </button>
                  </div>
                  <ul className="space-y-0.5">
                    {recents.map((term) => (
                      <li key={term} className="flex items-center justify-between rounded-xl px-2.5 py-2 hover:bg-bg-subtle">
                        <button
                          type="button"
                          onClick={() => setQuery(term)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-sm text-text"
                        >
                          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-text-muted" />
                          <span className="truncate">{term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecent(term)}
                          aria-label={t("palette.live.removeRecent", { term })}
                          className="p-1 text-text-muted hover:text-text"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Suggested Accounts */}
              {data?.suggestedPeople && data.suggestedPeople.length > 0 && (
                <section>
                  <h2 className="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                    <Users aria-hidden="true" className="h-3.5 w-3.5" />
                    {t("palette.live.suggested")}
                  </h2>
                  <ul className="space-y-0.5">
                    {data.suggestedPeople.map((u) => (
                      <li key={u.id}>
                        <Link
                          href={`/u/${u.handle}`}
                          onClick={() => onOpenChange(false)}
                          className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-bg-subtle"
                        >
                          <Avatar name={u.displayName} src={u.avatarUrl} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-text">@{u.handle}</p>
                            <p className="truncate text-xs text-text-muted">{t("palette.live.person.posts", { name: u.displayName, posts: u.postsCount })}</p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Trending Topics */}
              {data?.categories && data.categories.length > 0 && (
                <section className="px-2">
                  <h2 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
                    <TrendingUp aria-hidden="true" className="h-3.5 w-3.5" />
                    {t("palette.live.trending")}
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {data.categories.map((c) => (
                      <Link
                        key={c.slug}
                        href={`/products?category=${encodeURIComponent(c.slug)}`}
                        onClick={() => onOpenChange(false)}
                        className="rounded-full border border-border bg-bg-subtle px-3 py-1 text-xs font-medium text-text hover:border-primary hover:text-link"
                      >
                        #{c.name}
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : loading && !hasResults ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("palette.searching")}</p>
          ) : !hasResults ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-text">{t("palette.live.noMatches", { q: trimmed })}</p>
              <p className="mt-1 text-xs text-text-muted">{t("palette.live.noMatchesHint")}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Accounts */}
              {data.people.length > 0 && (
                <section>
                  <h2 className="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                    <Users aria-hidden="true" className="h-3.5 w-3.5" />
                    {t("palette.live.tab.people")}
                  </h2>
                  <ul className="space-y-0.5">
                    {data.people.map((u) => (
                      <li key={u.id}>
                        <button
                          type="button"
                          onClick={() => go(`/u/${u.handle}`, trimmed)}
                          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-bg-subtle"
                        >
                          <Avatar name={u.displayName} src={u.avatarUrl} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-text">@{u.handle}</p>
                            <p className="truncate text-xs text-text-muted">{t("palette.live.person.postsReviews", { name: u.displayName, posts: u.postsCount, reviews: u.reviewsCount })}</p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Posts & Reels */}
              {data.posts.length > 0 && (
                <section>
                  <h2 className="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                    <ImageIcon aria-hidden="true" className="h-3.5 w-3.5" />
                    {t("palette.live.tab.posts")}
                  </h2>
                  <ul className="space-y-0.5">
                    {data.posts.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => go(`/p/${p.id}`, trimmed)}
                          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-bg-subtle"
                        >
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-bg-subtle">
                            {p.thumbUrl ? (
                              <img src={p.thumbUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-text-muted">
                                {p.kind === "REEL" ? <Film className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-text">{p.caption || (p.kind === "REEL" ? t("palette.live.post.videoReel") : t("palette.live.post.photoPost"))}</p>
                            <p className="truncate text-xs text-text-muted">{t("palette.live.post.meta", { handle: p.authorHandle, kind: p.kind === "REEL" ? t("palette.live.post.reel") : t("palette.live.post.photo"), likes: p.likesCount })}</p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Products */}
              {data.products.length > 0 && (
                <section>
                  <h2 className="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                    <Package aria-hidden="true" className="h-3.5 w-3.5" />
                    {t("palette.live.tab.products")}
                  </h2>
                  <ul className="space-y-0.5">
                    {data.products.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => go(`/products/${p.slug}`, trimmed)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-bg-subtle"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-text">{p.name}</p>
                            <p className="truncate text-xs text-text-muted">{p.brandName ? `${p.brandName} · ` : ""}{p.category}</p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-bg-subtle px-2 py-0.5 text-xs font-semibold tabular-nums text-text">
                            <Star aria-hidden="true" className="h-3 w-3 fill-current text-star" />
                            {p.ratingAverage.toFixed(1)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Reviews */}
              {data.reviews.length > 0 && (
                <section>
                  <h2 className="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                    <Star aria-hidden="true" className="h-3.5 w-3.5" />
                    {t("palette.live.tab.reviews")}
                  </h2>
                  <ul className="space-y-0.5">
                    {data.reviews.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => go(`/products/${r.productSlug}#rv-${r.id}`, trimmed)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-bg-subtle"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-text">{r.title}</p>
                            <p className="truncate text-xs text-text-muted">{t("palette.live.review.meta", { handle: r.authorHandle, product: r.productName })}</p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-text">
                            <Star aria-hidden="true" className="h-3 w-3 fill-current text-star" />
                            {r.rating}.0
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Footer: See all results */}
        {trimmed && (
          <div className="border-t border-border bg-bg-subtle/50 px-4 py-2.5">
            <button
              type="button"
              onClick={() => go(`/search?q=${encodeURIComponent(trimmed)}${tab !== "all" ? `&tab=${tab}` : ""}`, trimmed)}
              className="flex w-full items-center justify-between text-xs font-semibold text-link hover:underline"
            >
              <span>{t("palette.viewAll", { q: trimmed })}</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
