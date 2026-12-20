"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { t, type MessageKey } from "@/i18n/en";
import { Badge } from "@/components/ui/Badge";

/** Admin console navigation, grouped by job. Every page and API still enforces roles itself. */
export const STAFF_GROUPS: readonly (readonly [MessageKey, readonly (readonly [string, MessageKey])[]])[] = [
  ["staff.group.overview", [["/admin", "staff.nav.dashboard"]]],
  ["staff.group.moderation", [
    ["/admin/moderation", "staff.nav.moderation"], ["/admin/social", "staff.nav.social"], ["/admin/media", "staff.nav.media"],
    ["/admin/proofs", "staff.nav.proofs"], ["/admin/appeals", "staff.nav.appeals"], ["/admin/enforcement", "staff.nav.enforcement"],
  ]],
  ["staff.group.trust", [
    ["/admin/fraud", "staff.nav.fraud"], ["/admin/users", "staff.nav.users"], ["/admin/sellers", "staff.nav.sellers"], ["/admin/seller-claims", "staff.nav.claims"],
  ]],
  ["staff.group.catalog", [
    ["/admin/product-approvals", "staff.nav.productApprovals"], ["/admin/products", "staff.nav.products"], ["/admin/categories", "staff.nav.categories"], ["/admin/product-import", "staff.nav.productImport"],
    ["/admin/trending", "staff.nav.trending"], ["/admin/store-search", "staff.nav.storeSearch"], ["/admin/bulk-import", "staff.nav.bulkImport"], ["/admin/affiliate", "staff.nav.affiliate"],
  ]],
  ["staff.group.business", [["/admin/billing", "staff.nav.billing"], ["/admin/business-plans", "staff.nav.businessPlans"]]],
  ["staff.group.platform", [
    ["/admin/announcements", "staff.nav.announcements"], ["/admin/settings", "staff.nav.settings"], ["/admin/approvals", "staff.nav.approvals"],
    ["/admin/audit", "staff.nav.audit"], ["/admin/team", "staff.nav.team"], ["/admin/transparency", "staff.nav.transparency"],
  ]],
];
export const STAFF_LINKS: readonly (readonly [string, MessageKey])[] = STAFF_GROUPS.flatMap(([, links]) => links);

const isCurrent = (pathname: string, href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));

/** Staff shell: rail ≥lg, horizontally scrolling segmented list below. Navigation only; every page and API enforces roles itself. */
export function AdminShellView({ pathname, children, badges }: { pathname: string; children: ReactNode; badges?: Readonly<Record<string, number>> }) {
  const title = STAFF_LINKS.find(([href]) => isCurrent(pathname, href))?.[1];
  const waiting = Object.values(badges ?? {}).reduce((s, n) => s + n, 0);
  return (
    <div className="bg-bg-subtle">
      {/* Admin top bar: where you are, find a user, what is waiting, and the way back to the public site. */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4">
          <Badge variant="staff">{t("staff.badge")}</Badge>
          <p className="min-w-0 truncate text-sm font-semibold text-text" title={t("staff.server.note")}>{title ? t(title) : "Admin"}</p>
          <form role="search" action="/admin/users" className="ms-auto hidden w-72 md:block">
            <label htmlFor="admin-q" className="sr-only">Search users</label>
            <input id="admin-q" name="q" type="search" maxLength={100} placeholder="Search users: email, @username, name"
              className="h-9 w-full rounded-md border border-border bg-bg px-3 text-sm text-text placeholder:text-text-muted focus:ring-2 focus:ring-primary" />
          </form>
          {waiting > 0 && (
            <Link href="/admin" className="ms-auto inline-flex h-8 shrink-0 items-center rounded-full bg-warning-bg px-3 text-xs font-bold tabular-nums text-warning md:ms-0">{waiting} waiting</Link>
          )}
          <Link href="/" className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-text hover:bg-bg-subtle ${waiting > 0 ? "" : "ms-auto md:ms-0"}`}>← {t("studio.exit")}</Link>
        </div>
      </header>
      <div className="mx-auto flex max-w-[90rem] flex-col lg:flex-row">
        <nav aria-label={t("staff.nav.label")} className="border-b border-border bg-surface lg:min-h-[calc(100vh-8rem)] lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex gap-1 overflow-x-auto px-2 py-1 lg:flex-col lg:gap-3 lg:overflow-visible lg:px-3 lg:py-4">
            {STAFF_GROUPS.map(([group, links]) => (
              <div key={group} className="flex shrink-0 gap-1 lg:block">
                <p className="hidden px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-text-muted lg:block">{t(group)}</p>
                <ul className="flex gap-1 lg:flex-col">
                  {links.map(([href, key]) => {
                    const current = isCurrent(pathname, href);
                    return (
                      <li key={href} className="shrink-0">
                        <Link href={href} aria-current={current ? "page" : undefined}
                          className={`inline-flex min-h-target w-full items-center rounded-md px-3 text-sm ${current ? "border-l-[3px] border-primary bg-bg-subtle font-semibold" : "border-l-[3px] border-transparent hover:bg-bg-subtle"}`}>{t(key)}{badges?.[href] ? <span className="ms-auto rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-bold tabular-nums text-warning" aria-label={`${badges[href]} waiting`}>{badges[href]}</span> : null}</Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

export function AdminShell({ children, badges }: { children: ReactNode; badges?: Readonly<Record<string, number>> }) {
  return <AdminShellView pathname={usePathname() ?? ""} badges={badges}>{children}</AdminShellView>;
}
