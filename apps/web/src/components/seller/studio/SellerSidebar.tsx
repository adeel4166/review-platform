"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, Code2, CreditCard, ExternalLink, IdCard, MessageSquare, Package, Send, ShieldCheck, Store, Users, type LucideIcon } from "lucide-react";

export interface StudioLabels {
  nav: string; overview: string; products: string; reviews: string; team: string; requests: string; analytics: string; widgets: string;
  profile: string; billing: string; verification: string; storefront: string; free: string; verified: string; unverified: string;
}

interface Item { key: string; href: string; label: string; Icon: LucideIcon; active: boolean; badge?: string; strong?: boolean }

/** Seller Studio navigation: left rail on large screens, a scrolling tab strip below. Labels come from the server (locale aware). */
export function SellerSidebar({ sellerId, name, slug, verified, isPro, canManage, labels }: {
  sellerId: string; name: string; slug: string; verified: boolean; isPro: boolean; canManage: boolean; labels: StudioLabels;
}) {
  const pathname = usePathname() ?? "";
  const view = useSearchParams()?.get("view") ?? "overview";
  const base = `/seller/${sellerId}`;
  const hub = pathname === base;
  const under = (p: string) => pathname === `${base}/${p}` || pathname.startsWith(`${base}/${p}/`);
  const items: Item[] = [
    { key: "overview", href: base, label: labels.overview, Icon: BarChart3, active: hub && !["products", "reviews", "team"].includes(view) },
    { key: "products", href: `${base}?view=products`, label: labels.products, Icon: Package, active: hub && view === "products" },
    { key: "reviews", href: `${base}?view=reviews`, label: labels.reviews, Icon: MessageSquare, active: hub && view === "reviews" },
    { key: "requests", href: `${base}/requests`, label: labels.requests, Icon: Send, active: under("requests") },
    { key: "analytics", href: `${base}/analytics`, label: labels.analytics, Icon: BarChart3, active: under("analytics") },
    { key: "widgets", href: `${base}/widgets`, label: labels.widgets, Icon: Code2, active: under("widgets") },
    { key: "profile", href: `${base}/profile`, label: labels.profile, Icon: IdCard, active: under("profile") },
    { key: "team", href: `${base}?view=team`, label: labels.team, Icon: Users, active: hub && view === "team" },
    { key: "billing", href: `${base}/billing`, label: labels.billing, Icon: CreditCard, active: under("billing"), badge: isPro ? "Pro" : labels.free, strong: isPro },
    ...(canManage ? [{ key: "verification", href: `${base}/verification`, label: labels.verification, Icon: ShieldCheck, active: under("verification") }] : []),
  ];
  return (
    <aside aria-label={labels.nav} className="border-b border-border bg-surface lg:min-h-[calc(100dvh-3.5rem)] lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div className="flex items-center gap-3 px-4 py-3 lg:py-5">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-link"><Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} /></span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-text">{name}</p>
          <p className={`text-xs ${verified ? "text-success" : "text-text-muted"}`}>{verified ? labels.verified : labels.unverified}</p>
        </div>
      </div>
      <nav aria-label={labels.nav} className="px-2 pb-2 lg:px-3 lg:pb-4">
        <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {items.map(({ key, href, label, Icon, active, badge, strong }) => (
            <li key={key} className="shrink-0">
              <Link href={href} aria-current={active ? "page" : undefined}
                className={`flex min-h-target items-center justify-between gap-2.5 rounded-lg px-3 text-sm transition-colors ${active ? "bg-primary-subtle font-semibold text-link" : "font-medium text-text-muted hover:bg-bg-subtle hover:text-text"}`}>
                <span className="flex items-center gap-2.5 whitespace-nowrap"><Icon aria-hidden="true" className="h-4 w-4" />{label}</span>
                {badge && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${strong ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted"}`}>{badge}</span>}
              </Link>
            </li>
          ))}
        </ul>
        <Link href={`/sellers/${slug}`} className="mt-3 hidden h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-bg-subtle text-xs font-semibold text-text hover:bg-surface lg:flex">
          {labels.storefront}<ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </nav>
    </aside>
  );
}
