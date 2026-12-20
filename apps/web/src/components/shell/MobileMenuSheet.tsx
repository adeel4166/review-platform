"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { ChevronRight, LockKeyhole, LogIn, Menu, Settings, UserPlus, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { useSessionUser } from "@/lib/use-session-user";
import { Avatar } from "@/components/ui/Avatar";
import { SignOutButton } from "@/components/SignOutButton";
import { useIsSeller } from "@/lib/use-is-seller";
import { NAV_ITEMS, itemsForMode } from "./nav";
import { useMode } from "./mode";
import { ThemeSwitch } from "./ThemeSwitch";

/** Items already one tap away in the phone bottom bar; everything else lives in this sheet. */
const IN_BOTTOM_BAR = new Set(["home", "search", "create", "saved", "profile", "shopHome", "explore", "compare"]);

/**
 * Phone "More" menu (Instagram settings-sheet pattern): opened from the top bar, slides up from the bottom.
 * Holds the secondary destinations, account links, appearance and log out, so the top bar stays to two icons.
 */
export function MobileMenuSheet() {
  const t = useT();
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const session = useSessionUser();
  const signedIn = session.kind === "in";
  // The staff console (every /admin page and API) is ADMIN/SUPER_ADMIN only, so only they get the entry point.
  const isStaff = signedIn && (session.user.role === "admin" || session.user.role === "super_admin");
  const isSeller = useIsSeller();
  // Existing business members already have the Seller Hub; the call to action is for everyone else.
  const showBecomeSeller = !signedIn || isSeller === false;

  // Close after any navigation.
  useEffect(() => { setOpen(false); }, [pathname]);

  const mode = useMode();
  const items = itemsForMode(NAV_ITEMS, mode).filter((i) => !IN_BOTTOM_BAR.has(i.key) && (!i.auth || signedIn) && (!i.staff || isStaff) && (!i.seller || isSeller === true));
  const profileHref = signedIn && session.user.handle ? `/u/${session.user.handle}` : "/account/profile";
  const row = "flex min-h-12 items-center gap-3.5 rounded-md px-3 text-[0.95rem] font-medium text-text transition-colors hover:bg-bg active:bg-bg";

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger
        aria-label={t("shell.openMenu")}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-text transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-focus outline-hidden"
      >
        <Menu aria-hidden="true" className="h-6 w-6" strokeWidth={1.7} />
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] bg-bg-inverse/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <D.Content
          className="apx-sheet fixed inset-x-0 bottom-0 z-[61] max-h-[88dvh] overflow-y-auto rounded-t-[1.5rem] bg-surface px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 text-text shadow-xl outline-hidden"
        >
          <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border" />
          <div className="mb-2 flex items-center justify-between">
            <D.Title className="text-lg font-bold">{t("shell.menu")}</D.Title>
            <D.Close aria-label={t("report.close")} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-bg hover:text-text">
              <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
            </D.Close>
          </div>
          <D.Description className="sr-only">{t("shell.menu.description")}</D.Description>

          {signedIn ? (
            <Link href={profileHref} className="mb-3 flex items-center gap-3 rounded-lg bg-bg p-3">
              <Avatar name={session.user.name} src={session.user.image} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{session.user.name}</span>
                {session.user.handle && <span className="block truncate text-sm text-text-muted">@{session.user.handle}</span>}
              </span>
              <ChevronRight aria-hidden="true" className="h-5 w-5 text-text-muted" strokeWidth={1.75} />
            </Link>
          ) : session.kind === "out" ? (
            <div className="mb-3 grid grid-cols-2 gap-2">
              <Link href="/login" className="apx-btn-soft min-h-11 text-sm"><LogIn aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{t("nav.signIn")}</Link>
              <Link href="/register" className="apx-btn min-h-11 text-sm"><UserPlus aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{t("nav.register")}</Link>
            </div>
          ) : null}

          <nav aria-label={t("shell.more")}>
            <ul className="flex flex-col">
              {items.map(({ key, label, href, icon: Icon, match }) => {
                const active = match(pathname);
                return (
                  <li key={key}>
                    <Link href={href} aria-current={active ? "page" : undefined} className={`${row} ${active ? "text-link" : ""}`}>
                      <Icon aria-hidden="true" className={`h-[22px] w-[22px] ${active ? "text-link" : "text-text-muted"}`} strokeWidth={1.6} />
                      <span className="flex-1">{t(label)}</span>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted/70" strokeWidth={1.75} />
                    </Link>
                  </li>
                );
              })}
              {signedIn && (
                <>
                  <li>
                    <Link href="/account/profile" className={row}>
                      <Settings aria-hidden="true" className="h-[22px] w-[22px] text-text-muted" strokeWidth={1.6} />
                      <span className="flex-1">{t("shell.accountSettings")}</span>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted/70" strokeWidth={1.75} />
                    </Link>
                  </li>
                  <li>
                    <Link href="/account/security/2fa/setup" className={row}>
                      <LockKeyhole aria-hidden="true" className="h-[22px] w-[22px] text-text-muted" strokeWidth={1.6} />
                      <span className="flex-1">{t("shell.title.security")}</span>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted/70" strokeWidth={1.75} />
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>

          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-2 px-1 text-xs font-bold uppercase tracking-wide text-text-muted">{t("theme.label")}</p>
            <ThemeSwitch />
          </div>

          {showBecomeSeller && <Link href="/sellers/new" className="apx-btn apx-btn-pill mt-5 w-full">{t("shell.title.becomeSeller")}</Link>}

          {signedIn && (
            <div className="mt-3 overflow-hidden rounded-md text-danger [&_button]:justify-center [&_button]:font-semibold [&_button]:text-danger [&_svg]:text-danger">
              <SignOutButton variant="row" />
            </div>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
