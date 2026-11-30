"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, CircleUserRound, Compass, House, Plus } from "lucide-react";
import { useSessionUser } from "@/lib/use-session-user";

/**
 * Phone dock (< md) in the ApexFans language: surface bar, muted outline icons, purple active state
 * and a raised round purple Create button. Safe-area aware.
 */
export function MobileBottomNav() {
  const pathname = usePathname() || "/";
  const session = useSessionUser();
  const profileHref =
    session.kind === "in" ? (session.user.handle ? `/u/${session.user.handle}` : "/account/profile") : session.kind === "out" ? "/login" : "/account/profile";

  const leftTabs = [
    { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
    { href: "/products", label: "Explore", icon: Compass, match: (p: string) => p.startsWith("/products") },
  ] as const;

  const rightTabs = [
    { href: "/bookmarks", label: "Saved", icon: Bookmark, match: (p: string) => p.startsWith("/bookmarks") },
    { href: profileHref, label: "Profile", icon: CircleUserRound, match: (p: string) => p.startsWith("/u/") || p.startsWith("/account") },
  ] as const;

  const createActive = pathname.startsWith("/create");

  const tab = (href: string, label: string, Icon: typeof House, active: boolean) => (
    <li key={label} className="h-full">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex h-full w-full flex-col items-center justify-center gap-1 transition-colors active:scale-95 motion-reduce:transition-none ${
          active ? "text-link" : "text-text-muted hover:text-text"
        }`}
      >
        <Icon aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={active ? 2 : 1.6} />
        <span className={`text-[10.5px] leading-none ${active ? "font-bold" : "font-semibold"}`}>{label}</span>
      </Link>
    </li>
  );

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgb(15_23_42/0.06)] backdrop-blur-lg md:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
        {leftTabs.map(({ href, label, icon, match }) => tab(href, label, icon, match(pathname)))}
        <li className="flex h-full items-center justify-center">
          <Link
            href="/create"
            aria-label="Create post"
            aria-current={createActive ? "page" : undefined}
            className={`-mt-6 inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-primary text-on-primary shadow-glow ring-4 ring-bg transition-transform active:scale-95 motion-reduce:transition-none ${
              createActive ? "bg-primary-hover" : ""
            }`}
          >
            <Plus aria-hidden="true" className="h-6 w-6" strokeWidth={2.5} />
          </Link>
        </li>
        {rightTabs.map(({ href, label, icon, match }) => tab(href, label, icon, match(pathname)))}
      </ul>
    </nav>
  );
}
