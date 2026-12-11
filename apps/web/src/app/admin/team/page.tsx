import Link from "next/link";
import { db } from "@/server/db";
import { staffPerformance } from "@/server/admin/audit";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Stat, Table, Tabs, fmtDateTime, td } from "@/components/admin/console/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team performance · Admin" };

/** Moderation team: actions per person, case speed and appeal overturn rate (a quality signal). */
export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await pageStaff("/admin/team");
  const days = Number((await searchParams).tab) === 7 ? 7 : Number((await searchParams).tab) === 90 ? 90 : 30;
  const p = await staffPerformance(db, days);
  return (
    <Page title="Team performance" intro="From the audit log. A high appeal overturn rate means decisions need review or clearer rules.">
      <Tabs path="/admin/team" current={String(days)} tabs={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Cases resolved" value={p.cases.resolved} />
        <Stat label="Median time to decision" value={p.cases.medianHours === null ? "—" : `${p.cases.medianHours} h`} tone={p.cases.medianHours !== null && p.cases.medianHours > 24 ? "danger" : undefined} />
        <Stat label="Appeals decided" value={p.appeals.decided} />
        <Stat label="Appeals overturned" value={`${p.appeals.overturnRate}%`} hint={`${p.appeals.overturned} of ${p.appeals.decided}`} tone={p.appeals.overturnRate > 20 ? "danger" : undefined} />
      </div>
      <Card title="Staff">
        <Table head={["Member", "Roles", "Actions", "Most frequent", "Last action"]} empty={!p.staff.length}>
          {p.staff.map((s) => (
            <tr key={s.id}>
              <td className={td}><Link href={`/admin/users/${s.id}`} className="font-semibold text-link">{s.name ?? s.id}</Link>{s.handle && <span className="block text-xs text-text-muted">@{s.handle}</span>}</td>
              <td className={td}>{s.roles.join(", ") || "—"}</td>
              <td className={`${td} tabular-nums`}>{s.actions}</td>
              <td className={td}>{s.top.map((x) => <span key={x.action} className="me-2 inline-block text-xs"><code>{x.action}</code> {x.count}</span>)}</td>
              <td className={td}>{s.lastAt ? <Link href={`/admin/audit?actorId=${s.id}`} className="text-link">{fmtDateTime(s.lastAt)}</Link> : <span className="text-text-muted">no actions</span>}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </Page>
  );
}
