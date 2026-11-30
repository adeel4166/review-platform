"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, Heart, MessageCircle, UserPlus, X } from "lucide-react";
import { t } from "@/i18n/en";
import { Avatar } from "./ui/Avatar";
import { SignOutButton } from "./SignOutButton";
import { useSessionUser } from "@/lib/use-session-user";

type State = { kind: "loading" } | { kind: "out" } | { kind: "in"; name: string; handle: string | null };

interface LiveNotif {
  id: string;
  type: string;
  entityType: string | null;
  entityId: string | null;
  data?: { actorHandle?: string; actorName?: string; kind?: string; preview?: string } | null;
}

const ghost = "inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-semibold text-link transition-colors hover:bg-primary-subtle motion-reduce:transition-none";
const primary = "inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-[background-color,box-shadow] hover:bg-primary-hover hover:shadow-glow motion-reduce:transition-none";

function formatToast(n: LiveNotif): { text: string; href: string } {
  const actor = n.data?.actorHandle ? `@${n.data.actorHandle}` : "Someone";
  if (n.type === "POST_LIKED") {
    return {
      text: `${actor} liked your ${n.data?.kind === "REEL" ? "reel" : "photo"}`,
      href: n.entityId ? `/p/${n.entityId}` : "/account/notifications",
    };
  }
  if (n.type === "POST_COMMENTED") {
    const q = n.data?.preview ? `: "${n.data.preview.slice(0, 48)}"` : "";
    return {
      text: `${actor} commented${q}`,
      href: n.entityId ? `/p/${n.entityId}` : "/account/notifications",
    };
  }
  if (n.type === "NEW_FOLLOWER") {
    return {
      text: `${actor} started following you`,
      href: n.data?.actorHandle ? `/u/${n.data.actorHandle}` : "/account/notifications",
    };
  }
  return { text: "You have a new notification", href: "/account/notifications" };
}

/** Session-aware actions with real-time unread bell badge & live toast alerts. */
export function HeaderAuth() {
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
    const interval = setInterval(() => { void poll(false); }, 10_000);
    const onFocus = () => { void poll(false); };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      clearInterval(interval);
      if (dismissTimer) clearTimeout(dismissTimer);
      window.removeEventListener("focus", onFocus);
    };
  }, [s.kind]);

  if (s.kind === "loading") return <span aria-hidden="true" className="inline-block h-11 w-11 shrink-0" />;
  if (s.kind === "out") {
    return (
      <span className="flex shrink-0 items-center gap-1.5 md:hidden">
        <Link href="/login" className={ghost}>{t("nav.signIn")}</Link>
        <Link href="/register" className={primary}>{t("nav.register")}</Link>
      </span>
    );
  }

  const toastInfo = toast ? formatToast(toast) : null;

  return (
    <>
      <span className="flex shrink-0 items-center gap-1">
        <Link
          href="/account/notifications"
          aria-label={unread > 0 ? `${t("notif.h1")} (${unread} unread)` : t("notif.h1")}
          className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-text-muted shadow-xs transition-colors hover:bg-primary-subtle hover:text-link motion-reduce:transition-none"
        >
          <Bell aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
          {unread > 0 && (
            <span className="absolute -end-0.5 -top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#f9197f] px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-bg">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
        <Link href={s.handle ? `/u/${s.handle}` : "/account/profile"} className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-1 text-sm font-semibold text-text transition-colors hover:bg-bg-subtle motion-reduce:transition-none md:hidden">
          <Avatar name={s.name} size="sm" />
          <span className="hidden max-w-[8rem] truncate sm:inline">{s.handle ? `@${s.handle}` : s.name}</span>
          <span className="sr-only">{t("nav.account")}</span>
        </Link>
        <span className="md:hidden"><SignOutButton variant="icon" /></span>
      </span>

      {toast && toastInfo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed end-4 top-20 z-50 flex max-w-xs items-center gap-3 rounded-lg bg-surface px-4 py-3 shadow-lg ring-1 ring-border"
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
            aria-label="Dismiss notification"
            className="shrink-0 rounded-md p-1 text-text-muted hover:bg-bg-subtle hover:text-text"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
