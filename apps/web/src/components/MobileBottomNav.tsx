"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, House, Plus, Search, ShoppingBag, type LucideIcon } from "lucide-react";
import { useSessionUser } from "@/lib/use-session-user";
import { Avatar } from "@/components/ui/Avatar";

/**
 * Phone tab bar (< md), Instagram pattern: five icon-only tabs (each with an accessible name),
 * active tab in brand purple with a small dot, a rounded-square gradient Create key in the middle,
 * and the signed-in user's own avatar for Profile. Saved, Compare, Notifications and the rest live in
 * the top-bar menu sheet. Safe-area aware.
 */
export function MobileBottomNav() {
  const pathname = usePathname() || "/";
  const session = useSessionUser();
  const signedIn = session.kind === "in";
  const profileHref = signedIn ? (session.user.handle ? `/u/${session.user.handle}` : "/account/profile") : session.kind === "out" ? "/login" : "/account/profile";
  const profileActive = signedIn && session.user.handle ? pathname === `/u/${session.user.handle}` || pathname.startsWith("/account/profile") : pathname.startsWith("/account/profile");

  const iconTab = (href: string, label: string, Icon: LucideIcon, active: boolean) => (
    <li key={label} className="h-full">
      <Link
        href={href}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={`relative flex h-full w-full items-center justify-center transition-colors active:scale-95 motion-reduce:transition-none ${
          active ? "text-link" : "text-text hover:text-link"
        }`}
      >
        <Icon aria-hidden="true" className="h-[26px] w-[26px]" strokeWidth={active ? 2.3 : 1.7} />
        <span aria-hidden="true" className={`absolute bottom-1.5 h-1 w-1 rounded-full bg-primary transition-opacity ${active ? "opacity-100" : "opacity-0"}`} />
      </Link>
    </li>
  );

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid h-[3.5rem] max-w-md grid-cols-5 items-center px-1">
        {iconTab("/", "Home", House, pathname === "/")}
        {iconTab("/search", "Search", Search, pathname.startsWith("/search"))}
        <li className="flex h-full items-center justify-center">
          <Link
            href="/create"
            aria-label="Create post"
            aria-current={pathname.startsWith("/create") ? "page" : undefined}
            className="inline-flex h-10 w-12 items-center justify-center rounded-[14px] bg-gradient-brand text-white shadow-glow transition-transform active:scale-95 motion-reduce:transition-none"
          >
            <Plus aria-hidden="true" className="h-6 w-6" strokeWidth={2.4} />
          </Link>
        </li>
        {iconTab("/products", "Shop products", ShoppingBag, pathname.startsWith("/products") || pathname.startsWith("/compare"))}
        <li className="h-full">
          <Link
            href={profileHref}
            aria-label="Profile"
            aria-current={profileActive ? "page" : undefined}
            className="relative flex h-full w-full items-center justify-center active:scale-95"
          >
            {signedIn ? (
              <span className={`rounded-full p-[2px] ${profileActive ? "bg-primary" : "bg-transparent"}`}>
                <Avatar name={session.user.name} src={session.user.image} size="sm" className="!h-7 !w-7 ring-2 ring-surface" />
              </span>
            ) : (
              <CircleUserRound aria-hidden="true" className="h-[26px] w-[26px] text-text" strokeWidth={1.7} />
            )}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
