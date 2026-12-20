"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CirclePlus, Ellipsis, LockKeyhole, LogIn, Settings } from "lucide-react";
import { useT } from "@/i18n/client";
import { useSessionUser } from "@/lib/use-session-user";
import { Avatar } from "@/components/ui/Avatar";
import { BrandMark, BrandWordmark } from "@/components/BrandMark";
import { SignOutButton } from "@/components/SignOutButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/primitives/dropdown-menu";
import { useIsSeller } from "@/lib/use-is-seller";
import { NAV_ITEMS, itemsForMode } from "./nav";
import { useMode } from "./mode";
import { ThemeSwitch } from "./ThemeSwitch";

/**
 * ApexFans left sidebar.
 * - md (tablet): 88px icon rail with tooltips via aria-label/title.
 * - lg+: 260px rail with logo, labelled nav, "Become a Seller" pill CTA and the signed-in user card.
 * Active item = surface "card" with purple label/icon; hover = surface fill + purple.
 */
export function AppSidebar() {
  const t = useT();
  const pathname = usePathname() || "/";
  const session = useSessionUser();
  const signedIn = session.kind === "in";
  // The staff console (every /admin page and API) is ADMIN/SUPER_ADMIN only, so only they get the entry point.
  const isStaff = signedIn && (session.user.role === "admin" || session.user.role === "super_admin");
  const isSeller = useIsSeller();
  // Existing business members already have the Seller Hub; the call to action is for everyone else.
  const showBecomeSeller = !signedIn || isSeller === false;
  const profileHref = signedIn && session.user.handle ? `/u/${session.user.handle}` : "/account/profile";

  const mode = useMode();
  const items = itemsForMode(NAV_ITEMS, mode).filter((i) => (!i.auth || signedIn) && (!i.staff || isStaff) && (!i.seller || isSeller === true));

  return (
    <aside
      aria-label={t("nav.main")}
      className="sticky top-0 z-30 hidden h-dvh w-[88px] shrink-0 p-2 md:flex lg:w-[260px] lg:p-3"
    >
      <div className="panel-glass flex min-h-0 w-full flex-col rounded-[30px] py-4">
      <div className="flex h-14 shrink-0 items-center justify-center px-5 lg:justify-start">
        <Link href="/" aria-label={t("shell.homeLink", { app: t("app.name") })} className="inline-flex items-center rounded-md">
          <BrandMark className="h-10 w-10 lg:hidden" />
          <span className="hidden lg:inline-flex"><BrandWordmark /></span>
        </Link>
      </div>

      <nav aria-label={t("nav.primary")} className="mt-4 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2.5 lg:px-2.5">
        <ul className="flex flex-col gap-1">
          {items.map(({ key, label, href, icon: Icon, match }) => {
            const resolved = key === "profile" ? profileHref : href;
            const active = match(pathname);
            return (
              <li key={key}>
                <Link
                  href={resolved}
                  aria-current={active ? "page" : undefined}
                  title={t(label)}
                  className={`tabbar-item group flex min-h-11 items-center justify-center gap-[18px] rounded-full px-[15px] text-[0.95rem] transition-colors duration-base motion-reduce:transition-none lg:justify-start ${
                    active
                      ? "font-semibold text-text"
                      : "font-medium text-text-muted hover:bg-bg-subtle hover:text-text"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-[22px] w-[22px] shrink-0 transition-colors ${active ? "text-text" : "text-text-muted group-hover:text-text"}`}
                    strokeWidth={1.6}
                  />
                  <span className="sr-only lg:not-sr-only lg:truncate">{t(label)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {showBecomeSeller && (
      <div className="shrink-0 px-2.5 pt-4">
        <Link
          href="/sellers/new"
          title={t("shell.title.becomeSeller")}
          // Guests: a quiet secondary button, so the hero's "Create an account" stays the one strong call to action.
          className={signedIn
            ? "apx-btn apx-btn-pill mx-auto flex h-12 w-12 !p-0 lg:h-auto lg:w-full lg:!px-[1.875rem] lg:!py-3"
            : "apx-btn-soft mx-auto flex h-12 w-12 rounded-full !p-0 text-sm font-semibold lg:h-auto lg:w-full lg:!px-[1.875rem] lg:!py-3"}
        >
          <CirclePlus aria-hidden="true" className="h-5 w-5 lg:h-4 lg:w-4" strokeWidth={2} />
          <span className="sr-only lg:not-sr-only">{t("shell.title.becomeSeller")}</span>
        </Link>
      </div>
      )}

      <div className="mt-4 flex shrink-0 justify-center px-2.5">
        <ThemeSwitch variant="icon" className="lg:hidden" />
        <ThemeSwitch className="hidden w-full lg:grid" />
      </div>

      <div className="mx-2.5 mt-4 shrink-0 border-t border-border pt-4">
        {session.kind === "loading" && <div aria-hidden="true" className="mx-auto h-11 w-11 rounded-full bg-bg-subtle lg:mx-0 lg:w-full lg:rounded-md" />}

        {session.kind === "out" && (
          // One entry point only; "Create account" lives in the home hero, the scroll wall and the sign-in page.
          <Link href="/login" title={t("nav.signIn")} className="apx-btn-soft min-h-10 w-full px-3 text-sm">
            <LogIn aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            <span className="sr-only lg:not-sr-only">{t("nav.signIn")}</span>
          </Link>
        )}

        {signedIn && (
          <div className="flex items-center justify-center gap-3 lg:justify-between lg:px-2">
            <Link href={profileHref} className="flex min-w-0 items-center gap-3 rounded-md" title={session.user.name}>
              <Avatar name={session.user.name} src={session.user.image} size="md" />
              <span className="hidden min-w-0 flex-col lg:flex">
                <span className="truncate text-[0.95rem] font-semibold leading-tight text-text">{session.user.name}</span>
                {session.user.handle && <span className="truncate text-xs text-text-muted">@{session.user.handle}</span>}
              </span>
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("nav.account")}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-muted outline-hidden transition-colors hover:bg-bg-subtle hover:text-text focus-visible:ring-2 focus-visible:ring-focus lg:inline-flex"
              >
                <Ellipsis aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" className="w-56">
                <DropdownMenuItem asChild>
                  <Link href={profileHref}><Avatar name={session.user.name} src={session.user.image} size="sm" />{t("shell.viewProfile")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/account/profile"><Settings aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{t("shell.settings")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/account/security/2fa/setup"><LockKeyhole aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{t("shell.title.security")}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <div className="px-0.5 py-0.5"><SignOutButton variant="row" /></div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
      </div>
    </aside>
  );
}
