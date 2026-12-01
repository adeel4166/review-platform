"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Avatar } from "../ui/Avatar";

interface FollowPerson {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  isSelf?: boolean;
  followId?: string | null;
}

/**
 * Interactive Instagram/ApexFans Profile Stats Bar:
 * - Posts & Reviews link directly to their tabs.
 * - Followers & Following open a live modal listing real users from MySQL with inline Follow / Unfollow buttons.
 */
export function ProfileStatsBar({
  handle,
  postsCount,
  reviewsCount,
  followersCount,
  followingCount,
  isOwn = false,
}: {
  handle: string;
  postsCount: number;
  reviewsCount: number;
  followersCount: number;
  followingCount: number;
  isOwn?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [modal, setModal] = useState<"followers" | "following" | null>(null);
  const [items, setItems] = useState<FollowPerson[] | null>(null);
  const [liveFollowingCount, setLiveFollowingCount] = useState(followingCount);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLiveFollowingCount(followingCount);
  }, [followingCount]);

  useEffect(() => {
    if (!modal) return;
    let active = true;
    setItems(null);
    fetch(`/api/users/${encodeURIComponent(handle)}/${modal}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: FollowPerson[] }) => {
        if (active) setItems(d.items ?? []);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setModal(null); };
    window.addEventListener("keydown", onKey);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [modal, handle]);

  async function toggleFollow(person: FollowPerson) {
    if (busyId) return;
    setBusyId(person.id);
    try {
      if (person.followId) {
        const res = await fetch(`/api/follows/${person.followId}`, { method: "DELETE" });
        if (res.status === 401) {
          router.push(`/login?callbackUrl=/u/${handle}`);
          return;
        }
        if (res.ok) {
          setItems((list) => list?.map((x) => (x.id === person.id ? { ...x, followId: null } : x)) ?? null);
          if (isOwn) setLiveFollowingCount((c) => Math.max(0, c - 1));
          router.refresh();
        }
      } else {
        const res = await fetch("/api/follows", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ targetType: "USER", targetId: person.id }),
        });
        if (res.status === 401) {
          router.push(`/login?callbackUrl=/u/${handle}`);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { id?: string };
          if (data.id) {
            setItems((list) => list?.map((x) => (x.id === person.id ? { ...x, followId: data.id! } : x)) ?? null);
            if (isOwn) setLiveFollowingCount((c) => c + 1);
            router.refresh();
          }
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  const cellCls = "group inline-flex flex-col items-start rounded-md py-0.5 text-left transition-opacity hover:opacity-75 sm:flex-row sm:items-baseline sm:gap-1";

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:gap-x-7">
        <Link href={`/u/${handle}`} className={cellCls}>
          <span className="text-[15px] font-bold tabular-nums text-text">{postsCount}</span>
          <span className="text-xs text-text-muted sm:text-sm">{t("profile.stats.posts")}</span>
        </Link>
        <Link href={`/u/${handle}?tab=reviews`} className={cellCls}>
          <span className="text-[15px] font-bold tabular-nums text-text">{reviewsCount}</span>
          <span className="text-xs text-text-muted sm:text-sm">{t("profile.stats.reviews")}</span>
        </Link>
        <button type="button" onClick={() => setModal("followers")} className={cellCls}>
          <span className="text-[15px] font-bold tabular-nums text-text">{followersCount}</span>
          <span className="text-xs text-text-muted sm:text-sm">{t("profile.stats.followers")}</span>
        </button>
        <button type="button" onClick={() => setModal("following")} className={cellCls}>
          <span className="text-[15px] font-bold tabular-nums text-text">{liveFollowingCount}</span>
          <span className="text-xs text-text-muted sm:text-sm">{t("profile.stats.following")}</span>
        </button>
      </div>

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="follow-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-bg-inverse/50 p-4 backdrop-blur-xs"
          onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-xl bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 id="follow-modal-title" className="text-sm font-bold capitalize text-text">
                {modal === "followers" ? t("profile.count.followers") : t("profile.count.following")}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label={t("profile.stats.close")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-muted hover:bg-bg-subtle hover:text-text"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {!items ? (
                <p className="py-8 text-center text-xs text-text-muted">{t("profile.stats.loading")}</p>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Users aria-hidden="true" className="h-7 w-7 text-text-muted" strokeWidth={1.5} />
                  <p className="mt-2 text-sm font-semibold text-text">
                    {modal === "followers" ? t("profile.stats.noFollowers") : t("profile.stats.noFollowing")}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((person) => (
                    <li key={person.handle} className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 transition-colors hover:bg-bg-subtle/60">
                      <Link
                        href={`/u/${person.handle}`}
                        onClick={() => setModal(null)}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <Avatar name={person.displayName} src={person.avatarUrl} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-text hover:underline">@{person.handle}</p>
                          <p className="truncate text-xs text-text-muted">{person.displayName}</p>
                        </div>
                      </Link>
                      {!person.isSelf && (
                        <button
                          type="button"
                          onClick={() => toggleFollow(person)}
                          disabled={busyId === person.id}
                          aria-pressed={!!person.followId}
                          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            person.followId
                              ? "border border-border bg-bg-subtle text-text hover:border-danger/40 hover:bg-danger-bg hover:text-danger"
                              : "bg-primary text-on-primary hover:bg-primary-hover"
                          }`}
                        >
                          {busyId === person.id ? "…" : person.followId ? t("profile.stats.unfollow") : t("follow.follow")}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
