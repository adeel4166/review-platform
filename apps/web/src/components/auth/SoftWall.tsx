"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";

/** Pages that never show the wall: sign-in flows, legal/trust pages, business tools, embeds and the like. */
const EXEMPT = /^\/(login|register|forgot-password|reset-password|verify-email|welcome|terms|privacy|trust|help|about|contact|transparency|report-content|business|billing|embed|invitations|claims|ownership-transfers|seller)(\/|$)/;

/**
 * Instagram-style soft wall for signed-out visitors: product, seller and review pages stay readable (and indexable), but after
 * scrolling about one screen a sign-in / sign-up dialog covers the page. Signed-in members never see it.
 */
export function SoftWall({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const active = !signedIn && !EXEMPT.test(path);

  useEffect(() => {
    setOpen(false);
    if (!active) return;
    const onScroll = () => { if (window.scrollY > window.innerHeight * 0.9) setOpen(true); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [active, path]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (!active || !open) return null;
  const back = encodeURIComponent(path);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-labelledby="softwall-h">
      <div className="w-full max-w-sm rounded-2xl bg-surface p-6 text-center shadow-xl">
        <h2 id="softwall-h" className="text-lg font-bold text-text">{t("wall.title")}</h2>
        <p className="mt-2 text-sm text-text-muted">{t("wall.body")}</p>
        <div className="mt-5 space-y-2">
          <Link href={`/register?callbackUrl=${back}`} className="apx-btn apx-btn-pill flex min-h-11 w-full items-center justify-center px-5 text-sm">{t("wall.signup")}</Link>
          <Link href={`/login?callbackUrl=${back}`} className="apx-btn-soft flex min-h-11 w-full items-center justify-center rounded-full px-5 text-sm">{t("wall.login")}</Link>
        </div>
      </div>
    </div>
  );
}

/** Inline card for the signed-out home page: the social feed is for members only. */
export function LoginPromptCard() {
  const t = useT();
  return (
    <section aria-labelledby="loginprompt-h" className="rounded-xl border border-border bg-surface p-6 text-center">
      <h2 id="loginprompt-h" className="text-lg font-bold text-text">{t("wall.title")}</h2>
      <p className="mt-2 text-sm text-text-muted">{t("wall.body")}</p>
      <div className="mx-auto mt-5 flex max-w-xs flex-col gap-2">
        <Link href="/register" className="apx-btn apx-btn-pill flex min-h-11 items-center justify-center px-5 text-sm">{t("wall.signup")}</Link>
        <Link href="/login" className="apx-btn-soft flex min-h-11 items-center justify-center rounded-full px-5 text-sm">{t("wall.login")}</Link>
      </div>
    </section>
  );
}
