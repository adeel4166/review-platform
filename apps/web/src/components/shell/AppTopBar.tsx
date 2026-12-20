"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, Search } from "lucide-react";
import { useT } from "@/i18n/client";
import { BrandWordmark } from "@/components/BrandMark";
import { HeaderAuth } from "@/components/HeaderAuth";
import { CommandPaletteTrigger } from "@/components/CommandPaletteTrigger";
import { MobileMenuSheet } from "./MobileMenuSheet";
import { pageTitleFor } from "./nav";
import { ModeSwitch } from "./ModeSwitch";

/** Top-level destinations reachable from the bottom bar: no back arrow on phones. */
const ROOTS = new Set(["/", "/shop", "/find", "/products","/compare", "/search", "/create", "/bookmarks"]);

/**
 * Sticky content header.
 * - Phones (Instagram pattern): wordmark on Home, otherwise back arrow + page title; right side is just
 *   notifications and the menu sheet (search, create and profile live in the bottom bar).
 * - md+: page icon + title on the left; search box (lg), Ctrl K palette and notifications on the right.
 */
export function AppTopBar() {
  const t = useT();
  const pathname = usePathname() || "/";
  const { label: labelKey, icon: Icon } = pageTitleFor(pathname);
  const label = t(labelKey);
  const isHome = pathname === "/";
  const showBack = !ROOTS.has(pathname);

  function goBack() {
    // history.back() is handled by the app router (popstate); a fresh tab with no history falls back to Home.
    if (window.history.length > 1) window.history.back();
    else window.location.assign("/");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/90 backdrop-blur-md supports-[backdrop-filter]:bg-bg/80">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-2 px-3 md:grid md:h-[70px] md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-3 md:px-6 lg:px-8">
        {/* Phone left side */}
        <div className="flex min-w-0 flex-1 items-center gap-1 md:hidden">
          {isHome ? (
            <Link href="/" aria-label={t("shell.homeLink", { app: t("app.name") })} className="inline-flex shrink-0 items-center ps-1">
              <BrandWordmark className="!text-[1rem] max-[479px]:flex-col max-[479px]:!items-start max-[479px]:!gap-0.5 max-[479px]:!text-[0.8rem]" />
            </Link>
          ) : (
            <>
              {showBack && (
                <button type="button" onClick={goBack} aria-label={t("shell.goBack")} className="-ms-1 liquid inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text">
                  <ChevronLeft aria-hidden="true" className="h-6 w-6" strokeWidth={1.8} />
                </button>
              )}
              <p className={`truncate text-[1.1rem] font-bold text-text ${showBack ? "" : "ps-1"}`}>{label}</p>
            </>
          )}
        </div>

        {/* md+ left side */}
        <div className="hidden min-w-0 items-center gap-2 md:flex">
          {showBack ? (
            <button type="button" onClick={goBack} aria-label={t("shell.goBack")} title={t("shell.back")} className="-ms-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface hover:text-link">
              <ChevronLeft aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.9} />
            </button>
          ) : (
            <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" strokeWidth={1.75} />
          )}
          <p className="truncate text-[1.2rem] font-bold text-text">{label}</p>
        </div>

        <ModeSwitch className="shrink-0 md:justify-self-center" />

        <div className="flex shrink-0 items-center gap-0.5 md:min-w-0 md:shrink md:justify-end md:gap-2.5">
          <form role="search" action="/search" className="hidden min-w-0 max-w-80 flex-1 lg:block">
            <label htmlFor="hdr-q" className="sr-only">{t("shell.search.label")}</label>
            <div className="relative">
              <input
                id="hdr-q"
                name="q"
                type="search"
                maxLength={100}
                placeholder={t("shell.search.placeholder")}
                className="h-11 w-full rounded-full border-0 bg-surface pe-11 ps-4 text-sm text-text shadow-xs outline-hidden transition-shadow placeholder:text-text-muted focus:ring-2 focus:ring-primary motion-reduce:transition-none"
              />
              <button type="submit" aria-label={t("nav.search")} className="absolute end-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-subtle hover:text-link">
                <Search aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </div>
          </form>
          {/* Ctrl/Cmd+K stays bound at every size; the button only shows where the inline search box is hidden. */}
          <span className="hidden md:inline-flex lg:hidden"><CommandPaletteTrigger /></span>
          <HeaderAuth />
          <span className="md:hidden"><MobileMenuSheet /></span>
        </div>
      </div>
    </header>
  );
}
