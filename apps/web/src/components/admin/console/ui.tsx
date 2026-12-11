import Link from "next/link";
import type { ReactNode } from "react";

/** Admin console building blocks (server-safe). Admin UI is English-only, like the rest of /admin. */

export const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "—");
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 16).replace("T", " ") : "—");
export const fmtNum = (n: number) => new Intl.NumberFormat("en-US").format(n);
export const fmtUsd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
export const fmtAge = (h: number | null) => (h === null ? "—" : h < 1 ? "<1 h" : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`);

export function Page({ title, intro, actions, children }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="space-y-5 px-4 py-6 md:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-text">{title}</h1>
          {intro && <p className="mt-1 max-w-3xl text-sm text-text-muted">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </main>
  );
}

export function Card({ title, actions, children, className = "" }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg bg-surface p-4 shadow-sm md:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-sm font-bold uppercase tracking-wide text-text-muted">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "danger" | "success" | "warning" }) {
  const color = tone === "danger" ? "text-danger" : tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : "text-text";
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-text-muted">{hint}</p>}
    </>
  );
  const cls = "block rounded-lg bg-surface p-4 shadow-sm";
  return href ? <Link href={href} className={`${cls} transition-colors hover:bg-bg-subtle`}>{body}</Link> : <div className={cls}>{body}</div>;
}

const PILL: Record<string, string> = {
  ACTIVE: "bg-success/10 text-success", VERIFIED: "bg-success/10 text-success", PUBLISHED: "bg-success/10 text-success", TRIALING: "bg-success/10 text-success",
  SUSPENDED: "bg-danger/10 text-danger", BANNED: "bg-danger/10 text-danger", REMOVED: "bg-danger/10 text-danger", REJECTED: "bg-danger/10 text-danger", CANCELED: "bg-danger/10 text-danger", PAST_DUE: "bg-danger/10 text-danger",
  PENDING: "bg-warning/10 text-warning", PENDING_VERIFICATION: "bg-warning/10 text-warning", CHECKOUT_STARTED: "bg-warning/10 text-warning", PAUSED: "bg-warning/10 text-warning",
};
export function Pill({ children, tone }: { children: string; tone?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${PILL[tone ?? children] ?? "bg-bg-subtle text-text-muted"}`}>{children}</span>;
}

/** Plain table with sticky header; `head` are column titles. Rows are passed as <tr> children. */
export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-border bg-bg-subtle text-xs uppercase tracking-wide text-text-muted">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
      {empty && <p className="px-3 py-6 text-center text-sm text-text-muted">Nothing here.</p>}
    </div>
  );
}
export const td = "px-3 py-2 align-top";

/** GET filter bar: inputs keep their values via defaultValue; submitting resets to page 1. */
export function Filters({ action, children }: { action: string; children: ReactNode }) {
  return (
    <form action={action} method="get" className="flex flex-wrap items-end gap-2 rounded-lg bg-surface p-3 shadow-sm">
      {children}
      <button type="submit" className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-semibold text-on-primary">Apply</button>
      <Link href={action} className="inline-flex h-9 items-center rounded-full px-3 text-xs font-semibold text-link">Reset</Link>
    </form>
  );
}
export const input = "h-9 rounded-md border border-border bg-bg px-3 text-sm text-text focus:outline-hidden focus:ring-2 focus:ring-primary";
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">{label}{children}</label>;
}

export function Pager({ path, params, page, pageSize, total }: { path: string; params: Record<string, string | undefined>; page: number; pageSize: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
    sp.set("page", String(p));
    return `${path}?${sp.toString()}`;
  };
  return (
    <nav aria-label="Pages" className="flex items-center justify-between text-sm text-text-muted">
      <span>{fmtNum(total)} result{total === 1 ? "" : "s"} · page {page} of {pages}</span>
      <span className="flex gap-2">
        {page > 1 && <Link href={href(page - 1)} className="font-semibold text-link">← Previous</Link>}
        {page < pages && <Link href={href(page + 1)} className="font-semibold text-link">Next →</Link>}
      </span>
    </nav>
  );
}

/** Tabs as links (?tab=…) so each view is shareable and works without JS. */
export function Tabs({ path, current, tabs }: { path: string; current: string; tabs: [string, string, number?][] }) {
  return (
    <nav aria-label="Sections" className="flex flex-wrap gap-1 rounded-lg bg-surface p-1 shadow-sm">
      {tabs.map(([key, label, count]) => (
        <Link key={key} href={`${path}?tab=${key}`} aria-current={current === key ? "page" : undefined}
          className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm ${current === key ? "bg-primary-subtle font-semibold text-text" : "text-text-muted hover:bg-bg-subtle"}`}>
          {label}{count !== undefined && <span className="rounded-full bg-bg-subtle px-1.5 text-[11px] tabular-nums">{count}</span>}
        </Link>
      ))}
    </nav>
  );
}
