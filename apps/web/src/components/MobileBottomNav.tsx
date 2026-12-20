"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, CircleUserRound, House, Plus, Scale, Search, ShoppingBag, type LucideIcon } from "lucide-react";
import { useT } from "@/i18n/client";
import { useSessionUser } from "@/lib/use-session-user";
import { Avatar } from "@/components/ui/Avatar";
import { useMode } from "@/components/shell/mode";

/**
 * Phone tab bar (< md), Instagram pattern: five icon-only tabs (each with an accessible name) and the signed-in user's
 * avatar for Profile. The tabs follow the Social | Shop switch in the top bar:
 * Social = Home, Search, Create (gradient key), Saved, Profile; Shop = Shop home, Products, Compare, Search, Profile.
 * Notifications and the rest live in the top-bar menu sheet. Safe-area aware.
 */
export function MobileBottomNav() {
  const t = useT();
  const pathname = usePathname() || "/";
  const mode = useMode();
  const session = useSessionUser();
  const signedIn = session.kind === "in";
  const profileHref = signedIn ? (session.user.handle ? `/u/${session.user.handle}` : "/account/profile") : session.kind === "out" ? "/login" : "/account/profile";
  const profileActive = signedIn && session.user.handle ? pathname === `/u/${session.user.handle}` || pathname.startsWith("/account/profile") : pathname.startsWith("/account/profile");

  const iconTab = (href: string, label: string, Icon: LucideIcon, active: boolean, short: string = label) => (
    <li key={href} className="h-full min-w-0 flex-1">
      <Link
        href={href}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={`tabbar-item flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full transition-colors active:scale-95 motion-reduce:transition-none ${
          active ? "text-link" : "text-text hover:text-link"
        }`}
      >
        <Icon aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.8} />
        <span aria-hidden="true" className="max-w-full truncate px-1 text-[0.66rem] font-semibold leading-none">{short}</span>
      </Link>
    </li>
  );

  const profileTab = (
    <li key="profile" className="h-full min-w-0 flex-1">
      <Link
        href={profileHref}
        aria-label={t("shell.nav.profile")}
        aria-current={profileActive ? "page" : undefined}
        className="tabbar-item flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full text-text active:scale-95"
      >
        {signedIn ? (
          <span className={`rounded-full p-[2px] ${profileActive ? "bg-primary" : "bg-transparent"}`}>
            <Avatar name={session.user.name} src={session.user.image} size="sm" className="!h-[20px] !w-[20px]" />
          </span>
        ) : (
          <CircleUserRound aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />
        )}
        <span aria-hidden="true" className="max-w-full truncate px-1 text-[0.66rem] font-semibold leading-none">{t("shell.nav.profile")}</span>
      </Link>
    </li>
  );

  // The one round button beside the capsule: Create on the Social side, Search on the Shop side.
  const round = mode === "shop"
    ? { href: "/search", label: t("shell.nav.search"), Icon: Search }
    : { href: "/create", label: t("shell.createPost"), Icon: Plus };

  const tabs = mode === "shop"
    ? [
        iconTab("/shop", t("shell.nav.shopHome"), House, pathname === "/shop", t("shell.nav.home")),
        iconTab("/products", t("shell.shopProducts"), ShoppingBag, pathname.startsWith("/products"), t("mode.shop")),
        iconTab("/compare", t("shell.title.compare"), Scale, pathname.startsWith("/compare")),
        profileTab,
      ]
    : [
        iconTab("/", t("shell.nav.home"), House, pathname === "/"),
        iconTab("/search", t("shell.nav.search"), Search, pathname.startsWith("/search")),
        iconTab("/bookmarks", t("shell.nav.saved"), Bookmark, pathname.startsWith("/bookmarks")),
        profileTab,
      ];

  return (
    <nav
      aria-label={t("shell.mobileNav")}
      className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-2 md:hidden"
    >
      <ul className="liquid flex h-16 min-w-0 flex-1 items-stretch gap-0.5 rounded-full p-1.5">{tabs}</ul>
      <Link
        href={round.href}
        aria-label={round.label}
        aria-current={pathname.startsWith(round.href) ? "page" : undefined}
        className="liquid inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-text active:scale-95"
      >
        <round.Icon aria-hidden="true" className="h-7 w-7" strokeWidth={2} />
      </Link>
    </nav>
  );
}
