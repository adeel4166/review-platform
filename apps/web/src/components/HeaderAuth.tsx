"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, Heart, MessageCircle, UserPlus, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/format";
import { useSessionUser } from "@/lib/use-session-user";

type State = { kind: "loading" } | { kind: "out" } | { kind: "in"; name: string; handle: string | null };

interface LiveNotif {
  id: string;
  type: string;
  entityType: string | null;
  entityId: string | null;
  data?: { actorHandle?: string; actorName?: string; kind?: string; preview?: string } | null;
}


function formatToast(n: LiveNotif, t: T): { text: string; href: string } {
  const actor = n.data?.actorHandle ? `@${n.data.actorHandle}` : t("notif.toast.someone");
  if (n.type === "POST_LIKED") {
    return {
      text: n.data?.kind === "REEL" ? t("notif.toast.likedReel", { actor }) : t("notif.toast.likedPhoto", { actor }),
      href: n.entityId ? `/p/${n.entityId}` : "/account/notifications",
    };
  }
  if (n.type === "POST_COMMENTED") {
    return {
      text: n.data?.preview ? t("notif.toast.commentedQuote", { actor, preview: n.data.preview.slice(0, 48) }) : t("notif.toast.commented", { actor }),
      href: n.entityId ? `/p/${n.entityId}` : "/account/notifications",
    };
  }
  if (n.type === "NEW_FOLLOWER") {
    return {
      text: t("notif.toast.followed", { actor }),
      href: n.data?.actorHandle ? `/u/${n.data.actorHandle}` : "/account/notifications",
    };
  }
  return { text: t("notif.toast.generic"), href: "/account/notifications" };
}

/** Session-aware actions with real-time unread bell badge & live toast alerts. */
export function HeaderAuth() {
  const t = useT();
  const session = useSessionUser();
  const s: State = session.kind === "in" ? { kind: "in", name: session.user.name, handle: session.user.handle } : session;
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<LiveNotif | null>(null);
  const lastSeenId = useRef<string | null>(null);

  useEffect(() => {
    if (s.kind !== "in") return;
    let active = true;
    let dismissTimer: ReturnType<typeof setTimeout> | null = null;

    async function poll(isInitial: boolean) {
      try {
        const res = await fetch("/api/me/notifications?unread=true", { cache: "no-store" });
        if (!res.ok || !active) return;
        const body = (await res.json()) as { unread?: number; items?: LiveNotif[] };
        setUnread(body.unread ?? 0);
        const newest = body.items?.[0];
        if (newest) {
          if (!isInitial && lastSeenId.current && newest.id !== lastSeenId.current) {
            setToast(newest);
            if (dismissTimer) clearTimeout(dismissTimer);
            dismissTimer = setTimeout(() => setToast(null), 4500);
          }
          lastSeenId.current = newest.id;
        }
      } catch {
        // ignore transient network error
      }
    }

    void poll(true);
    // QA: the bell used to poll every 10 s on every tab. Now every 45 s, and not at all while the tab is hidden.
    const interval = setInterval(() => { if (document.visibilityState === "visible") void poll(false); }, 45_000);
    const onFocus = () => { void poll(false); };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      clearInterval(interval);
      if (dismissTimer) clearTimeout(dismissTimer);
      window.removeEventListener("focus", onFocus);
    };
  }, [s.kind]);

  if (s.kind === "loading") return <span aria-hidden="true" className="inline-block h-10 w-10 shrink-0" />;
  if (s.kind === "out") {
    // Phones only: the sidebar carries sign-in on md+, the menu sheet carries "Create account".
    return (
      <Link href="/login" className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 max-[374px]:hidden text-sm font-bold text-on-primary transition-colors hover:bg-primary-hover md:hidden">
        {t("nav.signIn")}
      </Link>
    );
  }

  const toastInfo = toast ? formatToast(toast, t) : null;

  return (
    <>
      <Link
        href="/account/notifications"
        className="liquid relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text transition-colors hover:bg-surface hover:text-link motion-reduce:transition-none md:h-11 md:w-11 md:bg-surface md:text-text-muted md:shadow-xs md:hover:bg-primary-subtle"
      >
        {/* Name from content, not aria-label: the visible count badge then never mismatches the label (axe label-content-name-mismatch). */}
        <span className="sr-only">{unread > 0 ? t("notif.bellUnread", { label: t("notif.h1"), count: unread }) : t("notif.h1")}</span>
        <Bell aria-hidden="true" className="h-6 w-6 md:h-5 md:w-5" strokeWidth={1.6} />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute end-0.5 top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#f9197f] px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-bg md:-end-0.5 md:-top-0.5">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>

      {toast && toastInfo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 top-[4.25rem] z-50 flex items-center gap-3 rounded-lg bg-surface px-4 py-3 shadow-lg ring-1 ring-border md:inset-x-auto md:end-4 md:top-20 md:max-w-xs"
        >
          <span className="apx-tile apx-tile-purple h-9 w-9 rounded-full">
            {toast.type === "POST_LIKED" ? (
              <Heart aria-hidden="true" className="h-4 w-4 fill-current text-danger" />
            ) : toast.type === "POST_COMMENTED" ? (
              <MessageCircle aria-hidden="true" className="h-4 w-4 text-link" />
            ) : toast.type === "NEW_FOLLOWER" ? (
              <UserPlus aria-hidden="true" className="h-4 w-4 text-link" />
            ) : (
              <Bell aria-hidden="true" className="h-4 w-4 text-link" />
            )}
          </span>
          <Link href={toastInfo.href} onClick={() => setToast(null)} className="min-w-0 flex-1 text-xs font-medium leading-snug text-text hover:underline">
            {toastInfo.text}
          </Link>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t("notif.toast.dismiss")}
            className="shrink-0 rounded-md p-1 text-text-muted hover:bg-bg-subtle hover:text-text"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
