import Link from "next/link";
import { db } from "@/server/db";
import { getAdminDashboard } from "@/server/admin/dashboard";
import { pageStaff } from "@/server/page-auth";
import { moderationConfigState } from "@/server/approvals";
import { m6db } from "@/server/m6-routes";
import { Card, Page, Stat, fmtAge, fmtNum, fmtUsd } from "@/components/admin/console/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin dashboard" };

/** Admin home: what is waiting (and for how long), growth, integrity and revenue at a glance. */
export default async function AdminDashboardPage() {
  await pageStaff("/admin");
  const [d, cfg] = await Promise.all([getAdminDashboard(db), moderationConfigState(m6db).catch(() => null)]);
  const max = Math.max(1, ...d.signups.map((s) => s.count));
  return (
    <Page title="Dashboard" intro="Live numbers from the database. Queues are sorted by how much is waiting; the age is the oldest item.">
      {cfg && !cfg.activeVersion && (
        <Link href="/admin/approvals" role="alert" className="block rounded-xl border border-danger/40 bg-danger-bg p-4 text-sm hover:opacity-90">
          <span className="font-semibold text-danger">AI moderation is off: no active moderation config.</span>{" "}
          <span className="text-text">Every review and post waits for a human. {cfg.canBootstrap ? "Activate the default config" : "Request an activation"} on the Approvals page →</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Waiting in queues" value={fmtNum(d.waiting)} tone={d.waiting ? "warning" : "success"} hint="All moderation queues" />
        <Stat label="Active users" value={fmtNum(d.users.active)} hint={`+${fmtNum(d.users.new24h)} today · +${fmtNum(d.users.new7d)} this week`} href="/admin/users" />
        <Stat label="MRR" value={fmtUsd(d.revenue.mrr)} hint={`${d.revenue.live} paying · ${d.revenue.pastDue} past due · ${d.revenue.cancelling} cancelling`} href="/admin/billing" />
        <Stat label="Blocked/removed reviews (30 d)" value={`${d.integrity.rejectRate}%`} hint={`${fmtNum(d.integrity.rejected30)} of ${fmtNum(d.integrity.submitted30)}`} href="/admin/fraud" tone={d.integrity.rejectRate > 15 ? "danger" : undefined} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Queues" className="xl:col-span-2">
          <ul className="divide-y divide-border">
            {[...d.queues].sort((a, b) => b.count - a.count).map((q) => (
              <li key={q.key}>
                <Link href={q.href} className="flex items-center justify-between gap-3 py-2.5 hover:bg-bg-subtle">
                  <span className="text-sm font-medium text-text">{q.label}</span>
                  <span className="flex items-center gap-4 text-sm tabular-nums">
                    <span className={q.oldestHours !== null && q.oldestHours > 24 ? "text-danger" : "text-text-muted"}>oldest {fmtAge(q.oldestHours)}</span>
                    <span className={`min-w-10 rounded-full px-2 py-0.5 text-center font-bold ${q.count ? "bg-warning-bg text-warning" : "bg-bg-subtle text-text-muted"}`}>{q.count}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Sign-ups, last 14 days">
          <div className="flex h-32 items-end gap-1" role="img" aria-label={`Sign-ups per day: ${d.signups.map((s) => `${s.day} ${s.count}`).join(", ")}`}>
            {d.signups.map((s) => (
              <div key={s.day} title={`${s.day}: ${s.count}`} className="flex-1 rounded-t bg-primary/70" style={{ height: `${Math.max(4, (s.count / max) * 100)}%` }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-text-muted"><span>{d.signups[0]?.day.slice(5)}</span><span>{d.signups.at(-1)?.day.slice(5)}</span></div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Reviews (7 d)" value={fmtNum(d.content.reviews7d)} href="/admin/moderation" />
        <Stat label="Posts & reels (7 d)" value={fmtNum(d.content.posts7d)} href="/admin/social" />
        <Stat label="Open review reports" value={fmtNum(d.content.reportsOpen)} href="/admin/moderation" tone={d.content.reportsOpen ? "warning" : undefined} />
        <Stat label="Suspended / banned" value={fmtNum(d.users.suspended)} hint={`${d.integrity.warnings} business warning(s)`} href="/admin/users?status=SUSPENDED" />
      </div>
    </Page>
  );
}
