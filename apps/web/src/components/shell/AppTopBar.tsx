"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { t } from "@/i18n/en";
import { BrandWordmark } from "@/components/BrandMark";
import { HeaderAuth } from "@/components/HeaderAuth";
import { CommandPaletteTrigger } from "@/components/CommandPaletteTrigger";
import { pageTitleFor } from "./nav";

/**
 * ApexFans sticky content header: page icon + title on the left (md+), wordmark on phones,
 * filled "Search…" box and session actions on the right. Sits on the page canvas with a hairline bottom border.
 */
export function AppTopBar() {
  const pathname = usePathname() || "/";
  const { label, icon: Icon } = pageTitleFor(pathname);
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-bg/90 backdrop-blur-md supports-[backdrop-filter]:bg-bg/80">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-3 px-4 md:h-[70px] md:px-6 lg:px-8">
        <Link href="/" aria-label={`${t("app.name")} home`} className="inline-flex shrink-0 items-center md:hidden">
          <BrandWordmark className="!text-[1.2rem]" />
        </Link>
        <p className="hidden min-w-0 items-center gap-2.5 text-[1.2rem] font-bold text-text md:flex">
          <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" strokeWidth={1.75} />
          <span className="truncate">{label}</span>
        </p>

        <div className="flex shrink-0 items-center gap-1.5 md:gap-2.5">
          <form role="search" action="/search" className="hidden w-64 lg:block xl:w-80">
            <label htmlFor="hdr-q" className="sr-only">Search people, posts, products</label>
            <div className="relative">
              <input
                id="hdr-q"
                name="q"
                type="search"
                maxLength={100}
                placeholder="Search people, posts, products…"
                className="h-11 w-full rounded-[10px] border-0 bg-surface pe-11 ps-4 text-sm text-text shadow-xs outline-hidden transition-shadow placeholder:text-text-muted focus:ring-2 focus:ring-primary motion-reduce:transition-none"
              />
              <button type="submit" aria-label={t("nav.search")} className="absolute end-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-subtle hover:text-link">
                <Search aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </div>
          </form>
          <CommandPaletteTrigger />
          <HeaderAuth />
        </div>
      </div>
    </header>
  );
}
