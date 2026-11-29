import Link from "next/link";
import { Compass, PlusSquare, Scale, Search } from "lucide-react";
import { t } from "@/i18n/en";
import { BrandMark } from "./BrandMark";
import { HeaderAuth } from "./HeaderAuth";
import { ThemeToggle } from "./ThemeToggle";
import { CommandPaletteTrigger } from "./CommandPaletteTrigger";

const navLink = "inline-flex min-h-target shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-text-muted transition-colors hover:bg-bg-subtle hover:text-text motion-reduce:transition-none";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between gap-3 px-4 md:h-16 md:px-6">
        <Link href="/" className="inline-flex min-h-target shrink-0 items-center gap-2.5 whitespace-nowrap text-[17px] font-semibold tracking-tight text-text">
          <BrandMark className="h-7 w-7 text-text" />
          <span>{t("app.name")}</span>
        </Link>

        <form role="search" action="/search" className="hidden w-56 shrink-0 md:block lg:w-72">
          <label htmlFor="hdr-q" className="sr-only">Search people, posts, products</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" strokeWidth={1.75} />
            <input
              id="hdr-q"
              name="q"
              type="search"
              maxLength={100}
              placeholder="Search people, posts, products…"
              className="h-9 w-full rounded-full border border-border bg-bg-subtle pe-3 ps-9 text-sm text-text transition-colors placeholder:text-text-muted focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus motion-reduce:transition-none"
            />
          </div>
        </form>

        <nav aria-label={t("nav.main")} className="hidden shrink-0 items-center gap-1 lg:flex">
          <Link href="/products" className={navLink}><Compass aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} /><span>{t("nav.products")}</span></Link>
          <Link href="/create" className={navLink}><PlusSquare aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} /><span>Create</span></Link>
          <Link href="/compare" className={navLink}><Scale aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} /><span>{t("compare.h1")}</span></Link>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <CommandPaletteTrigger />
          <ThemeToggle />
          <HeaderAuth />
        </div>
      </div>
    </header>
  );
}
