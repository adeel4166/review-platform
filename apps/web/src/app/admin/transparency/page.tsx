import Link from "next/link";
import { db } from "@/server/db";
import { transparencyQuery, transparencyReport } from "@/server/admin/transparency";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Tabs, fmtDate, fmtNum } from "@/components/admin/console/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transparency report · Admin" };

/** Period report of moderation numbers (counts only) to publish or share with regulators; CSV download. */
export default async function TransparencyAdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await pageStaff("/admin/transparency");
  const { days } = transparencyQuery.parse({ days: (await searchParams).tab });
  const r = await transparencyReport(db, days);
  return (
    <Page title="Transparency report" intro={<>Counts for the selected period, no personal data. The public <Link href="/transparency" className="text-link">transparency page</Link> shows live totals.</>}
      actions={<a href={`/api/admin/transparency?days=${days}`} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold">Download CSV</a>}>
      <Tabs path="/admin/transparency" current={String(days)} tabs={[["30", "30 days"], ["90", "90 days"], ["180", "180 days"], ["365", "12 months"]]} />
      <Card title={`${fmtDate(r.from)} – ${fmtDate(r.to)}`}>
        <dl className="divide-y divide-border">
          {r.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">{k}</dt><dd className="font-semibold tabular-nums text-text">{k.includes("%") ? `${v}%` : fmtNum(v)}</dd></div>)}
        </dl>
      </Card>
    </Page>
  );
}
