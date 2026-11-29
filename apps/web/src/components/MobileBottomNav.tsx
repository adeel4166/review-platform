"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Compass, Home, Plus, User } from "lucide-react";

/**
 * Premium fixed glassmorphic mobile bottom dock (< md):
 * Stays locked cleanly at the bottom of the viewport with an elevated center Create button,
 * subtle active pill highlights, and safe-area support for mobile browsers.
 */
export function MobileBottomNav() {
  const pathname = usePathname() || "/";
  const [profileHref, setProfileHref] = useState("/account/profile");

  useEffect(() => {
    let live = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((b: { user?: { id?: string; handle?: string | null } }) => {
        if (!live) return;
        if (b?.user?.handle) setProfileHref(`/u/${b.user.handle}`);
        else if (!b?.user?.id) setProfileHref("/login");
      })
      .catch(() => { /* keep default */ });
    return () => { live = false; };
  }, [pathname]);

  const leftTabs = [
    { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
    { href: "/products", label: "Explore", icon: Compass, match: (p: string) => p.startsWith("/products") },
  ] as const;

  const rightTabs = [
    { href: "/bookmarks", label: "Saved", icon: Bookmark, match: (p: string) => p.startsWith("/bookmarks") },
    { href: profileHref, label: "Profile", icon: User, match: (p: string) => p.startsWith("/u/") || p.startsWith("/account") },
  ] as const;

  const createActive = pathname.startsWith("/create");

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-lg md:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
        {leftTabs.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={label} className="h-full">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-full w-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 motion-reduce:transition-none ${
                  active ? "text-primary" : "text-text-muted hover:text-text"
                }`}
              >
                <span className={`inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors ${active ? "bg-primary-subtle" : ""}`}>
                  <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
                </span>
                <span className="text-[10px] font-semibold leading-none">{label}</span>
              </Link>
            </li>
          );
        })}

        {/* Elevated Center Create Button */}
        <li className="flex h-full items-center justify-center">
          <Link
            href="/create"
            aria-label="Create post"
            aria-current={createActive ? "page" : undefined}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-brand text-on-primary shadow-md transition-transform active:scale-95 motion-reduce:transition-none ${
              createActive ? "ring-2 ring-focus ring-offset-2 ring-offset-surface" : ""
            }`}
          >
            <Plus aria-hidden="true" className="h-6 w-6" strokeWidth={2.5} />
          </Link>
        </li>

        {rightTabs.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={label} className="h-full">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-full w-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 motion-reduce:transition-none ${
                  active ? "text-primary" : "text-text-muted hover:text-text"
                }`}
              >
                <span className={`inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors ${active ? "bg-primary-subtle" : ""}`}>
                  <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
                </span>
                <span className="text-[10px] font-semibold leading-none">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
