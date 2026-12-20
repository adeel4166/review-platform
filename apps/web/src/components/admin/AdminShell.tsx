"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ADMIN_CHANGED } from "@/lib/upload";
import {
  ChevronDown, ClipboardCheck, CreditCard, DownloadCloud, FileText, Flag, Gavel,Image as ImageIcon, LayoutDashboard,
  Megaphone, Menu, MessageSquareWarning, Package, PackageCheck, Receipt, Scale, ScrollText, Search, Settings, ShieldAlert, ShoppingBag,
  SlidersHorizontal, Star, Store, Tag, Tags, TrendingUp, UserCheck, Users, UsersRound, type LucideIcon,
} from "lucide-react";
import { t, type MessageKey } from "@/i18n/en";
import { Badge } from "@/components/ui/Badge";

/** href, label, icon, and one plain sentence saying what the page is for (shown in the top bar). */
type NavItem = readonly [string, MessageKey, LucideIcon, string];

/** Admin console navigation, grouped by job. Every page and API still enforces roles itself. */
export const STAFF_GROUPS: readonly (readonly [MessageKey, readonly NavItem[]])[] = [
  ["staff.group.overview", [["/admin", "staff.nav.dashboard", LayoutDashboard, "Today at a glance: what is waiting and how the site is doing."]]],
  ["staff.group.moderation", [
    ["/admin/moderation", "staff.nav.moderation", Star, "Approve or reject new reviews and seller replies."],
    ["/admin/reports", "staff.nav.reports", Flag, "Reviews and business replies that people reported."],
    ["/admin/social", "staff.nav.social", MessageSquareWarning, "Check posts, comments and questions that people reported."],
    ["/admin/media", "staff.nav.media", ImageIcon, "Uploaded photos and videos that need a look."],
    ["/admin/proofs", "staff.nav.proofs", Receipt, "Check receipts to mark a review as a verified purchase."],
    ["/admin/product-approvals", "staff.nav.productApprovals", PackageCheck, "Products sellers added that are waiting to go live."],
    ["/admin/seller-claims", "staff.nav.claims", UserCheck, "Businesses asking to own their seller page."],
    ["/admin/appeals", "staff.nav.appeals", Scale, "People asking you to look again at a decision."],
  ]],
  ["staff.group.catalog", [
    ["/admin/products", "staff.nav.products", Package, "All products on the site: edit, merge, fix buy links."],
    ["/admin/categories", "staff.nav.categories", Tags, "The categories shoppers browse."],
  ]],
  ["staff.group.amazon", [
    ["/admin/trending", "staff.nav.trending", TrendingUp, "See what sells on Amazon right now and pick products to add."],
    ["/admin/bulk-import", "staff.nav.bulkImport", DownloadCloud, "Add many Amazon products at once: paste, fetch, check, publish."],
    ["/admin/product-import", "staff.nav.productImport", SlidersHorizontal, "Rules and limits for importing from Amazon."],
    ["/admin/store-search", "staff.nav.storeSearch", Search, "Cost of the store search on the Find page, and its daily limit."],
    ["/admin/affiliate", "staff.nav.affiliate", Tag, "Your affiliate tags, added to Buy links."],
  ]],
  ["staff.group.trust", [
    ["/admin/users", "staff.nav.users", Users, "Find a person, see their history, suspend if needed."],
    ["/admin/sellers", "staff.nav.sellers", Store, "All sellers, and public warnings on them."],
    ["/admin/fraud", "staff.nav.fraud", ShieldAlert, "Suspicious patterns such as fake review groups."],
    ["/admin/enforcement", "staff.nav.enforcement", Gavel, "Penalties given to accounts."],
  ]],
  ["staff.group.business", [
    ["/admin/billing", "staff.nav.billing", CreditCard, "Seller subscriptions and payments."],
    ["/admin/business-plans", "staff.nav.businessPlans", ShoppingBag, "Paid plans and sponsored placement."],
  ]],
  ["staff.group.platform", [
    ["/admin/announcements", "staff.nav.announcements", Megaphone, "Send a message to your users."],
    ["/admin/settings", "staff.nav.settings", Settings, "Site banner, sign-ups and post approval."],
  ]],
  ["staff.group.records", [
    ["/admin/approvals", "staff.nav.approvals", ClipboardCheck, "Sensitive admin actions that need a second admin."],
    ["/admin/audit", "staff.nav.audit", ScrollText, "Who did what, and when."],
    ["/admin/team", "staff.nav.team", UsersRound, "Your staff, their roles and workload."],
    ["/admin/transparency", "staff.nav.transparency", FileText, "Public numbers on moderation."],
  ]],
];
export const STAFF_LINKS: readonly (readonly [string, MessageKey])[] = STAFF_GROUPS.flatMap(([, links]) => links.map(([href, key]) => [href, key] as const));

const isCurrent = (pathname: string, href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));
/** Always open, so the daily work is one click away; other sections open when you are inside them. */
const ALWAYS_OPEN: readonly string[] = ["staff.group.overview", "staff.group.moderation"];

const count = "ms-auto rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-bold tabular-nums text-warning";

/** Staff shell: sidebar ≥lg, a Menu button below. Navigation only; every page and API enforces roles itself. */
export function AdminShellView({ pathname, children, badges }: { pathname: string; children: ReactNode; badges?: Readonly<Record<string, number>> }) {
  const [menu, setMenu] = useState(false);
  const group = STAFF_GROUPS.find(([, links]) => links.some(([href]) => isCurrent(pathname, href)));
  const page = group?.[1].find(([href]) => isCurrent(pathname, href));
  const waiting = Object.values(badges ?? {}).reduce((s, n) => s + n, 0);
  return (
    <div className="min-h-screen bg-bg-subtle">
      {/* Admin top bar: where you are and what the page is for, find a user, what is waiting, back to the public site. */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="flex h-16 items-center gap-3 px-3 lg:px-5">
          <button type="button" aria-expanded={menu} aria-controls="admin-nav" onClick={() => setMenu((m) => !m)} className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border lg:hidden">
            <Menu aria-hidden="true" className="h-5 w-5" /><span className="sr-only">Menu</span>
          </button>
          <span className="hidden lg:block lg:w-56"><Badge variant="staff">{t("staff.badge")}</Badge></span>
          <div className="min-w-0 flex-1" title={t("staff.server.note")}>
            <p className="truncate text-sm font-semibold text-text">
              {page && group && <span className="hidden font-normal text-text-muted sm:inline">{t(group[0])} / </span>}{page ? t(page[1]) : "Admin"}
            </p>
            {page && <p className="truncate text-xs text-text-muted">{page[3]}</p>}
          </div>
          <form role="search" action="/admin/users" className="hidden w-64 xl:block">
            <label htmlFor="admin-q" className="sr-only">Search users</label>
            <input id="admin-q" name="q" type="search" maxLength={100} placeholder="Search users: email, @username, name"
              className="h-9 w-full rounded-md border border-border bg-bg px-3 text-sm text-text placeholder:text-text-muted focus:ring-2 focus:ring-primary" />
          </form>
          {waiting > 0 && (
            <Link href="/admin" className="inline-flex h-8 shrink-0 items-center rounded-full bg-warning-bg px-3 text-xs font-bold tabular-nums text-warning">{waiting} waiting</Link>
          )}
          <Link href="/" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-text hover:bg-bg-subtle">← {t("studio.exit")}</Link>
        </div>
      </header>
      <div className="flex flex-col lg:flex-row">
        <nav id="admin-nav" aria-label={t("staff.nav.label")}
          className={`${menu ? "block" : "hidden"} border-b border-border bg-surface lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r`}>
          <div className="space-y-1 p-3">
            {STAFF_GROUPS.map(([name, links]) => {
              const open = ALWAYS_OPEN.includes(name) || name === group?.[0];
              const inside = links.reduce((s, [href]) => s + (badges?.[href] ?? 0), 0);
              return (
                <details key={name} open={open} className="group">
                  <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md px-3 pt-1 text-[11px] font-bold uppercase tracking-wider text-text-muted hover:bg-bg-subtle [&::-webkit-details-marker]:hidden">
                    {t(name)}
                    {inside > 0 && <span className={`${count} group-open:hidden`}>{inside}</span>}
                    <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform group-open:rotate-180 ${inside > 0 ? "group-open:ms-auto" : "ms-auto"}`} />
                  </summary>
                  <ul className="mt-1 space-y-0.5">
                    {links.map(([href, key, Icon]) => {
                      const current = isCurrent(pathname, href);
                      return (
                        <li key={href}>
                          <Link href={href} aria-current={current ? "page" : undefined} onClick={() => setMenu(false)}
                            className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-sm ${current ? "bg-primary font-semibold text-on-primary" : "text-text hover:bg-bg-subtle"}`}>
                            <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${current ? "" : "text-text-muted"}`} strokeWidth={2} />
                            <span className="min-w-0 truncate">{t(key)}</span>
                            {badges?.[href] ? <span className={count} aria-label={`${badges[href]} waiting`}>{badges[href]}</span> : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0 flex-1"><div className="mx-auto max-w-[76rem]">{children}</div></div>
      </div>
    </div>
  );
}

export function AdminShell({ children, badges }: { children: ReactNode; badges?: Readonly<Record<string, number>> }) {
  // The counters come from the server layout: reload them as soon as any admin queue records a decision.
  const router = useRouter();
  useEffect(() => {
    const reload = () => router.refresh();
    window.addEventListener(ADMIN_CHANGED, reload);
    return () => window.removeEventListener(ADMIN_CHANGED, reload);
  }, [router]);
  return <AdminShellView pathname={usePathname() ?? ""} badges={badges}>{children}</AdminShellView>;
}
