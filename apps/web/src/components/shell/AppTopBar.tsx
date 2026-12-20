"use client";

import { usePathname } from "next/navigation";
import { ChevronLeft, Search } from "lucide-react";
import { useT } from "@/i18n/client";
import { HeaderAuth } from "@/components/HeaderAuth";
import { CommandPaletteTrigger } from "@/components/CommandPaletteTrigger";
import { MobileMenuSheet } from "./MobileMenuSheet";
import { pageTitleFor } from "./nav";
import { ModeSwitch } from "./ModeSwitch";

/** Top-level destinations reachable from the bottom bar: no back arrow on phones. */
const ROOTS = new Set(["/", "/shop", "/find", "/products","/compare", "/search", "/create", "/bookmarks"]);

/**
 * Sticky content header.
 * - Phones: notifications (or Sign in) left, Social | Shop centred, menu sheet right; no name or page title
 *   (search, create and profile live in the bottom bar).
 * - md+: page icon + title on the left; search box (lg), Ctrl K palette and notifications on the right.
 */
export function AppTopBar() {
  const t = useT();
  const pathname = usePathname() || "/";
  const { label: labelKey, icon: Icon } = pageTitleFor(pathname);
  const label = t(labelKey);
  const showBack = !ROOTS.has(pathname);

  function goBack() {
    // history.back() is handled by the app router (popstate); a fresh tab with no history falls back to Home.
    if (window.history.length > 1) window.history.back();
    else window.location.assign("/");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/90 backdrop-blur-md supports-[backdrop-filter]:bg-bg/80">
      <div className="mx-auto grid h-14 max-w-[1180px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 md:h-[70px] md:gap-3 md:px-6 lg:px-8">
        {/* Phone: bell on one side, Social | Shop in the middle, menu on the other. No name or title; back arrow only below the top level. */}
        {showBack && (
          <button type="button" onClick={goBack} aria-label={t("shell.goBack")} className="liquid col-start-1 row-start-1 inline-flex h-10 w-10 shrink-0 items-center justify-center justify-self-start rounded-full text-text md:hidden">
            <ChevronLeft aria-hidden="true" className="h-6 w-6" strokeWidth={1.8} />
          </button>
        )}

        {/* md+ left side */}
        <div className="col-start-1 row-start-1 hidden min-w-0 items-center gap-2 md:flex">
          {showBack ? (
            <button type="button" onClick={goBack} aria-label={t("shell.goBack")} title={t("shell.back")} className="-ms-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface hover:text-link">
              <ChevronLeft aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.9} />
            </button>
          ) : (
            <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" strokeWidth={1.75} />
          )}
          <p className="truncate text-[1.2rem] font-bold text-text">{label}</p>
        </div>

        <ModeSwitch className="col-start-2 row-start-1 shrink-0 justify-self-center" />

        <div className="contents md:col-start-3 md:row-start-1 md:flex md:min-w-0 md:items-center md:justify-end md:gap-2.5">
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
          <span className={`col-start-1 row-start-1 flex items-center justify-self-start md:col-auto md:row-auto md:ms-0 md:justify-self-auto ${showBack ? "ms-11" : ""}`}><HeaderAuth /></span>
          <span className="col-start-3 row-start-1 justify-self-end md:hidden"><MobileMenuSheet /></span>
        </div>
      </div>
    </header>
  );
}
