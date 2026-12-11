import Link from "next/link";
import { db } from "@/server/db";
import { adminBilling, billingQuery } from "@/server/admin/billing";
import { pageStaff } from "@/server/page-auth";
import { Field, Filters, Page, Pager, Pill, Stat, Table, fmtDate, fmtNum, fmtUsd, input, td } from "@/components/admin/console/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing · Admin" };

/** Seller subscriptions (Paddle): revenue, plan mix and accounts at risk. Refunds and credits are done in Paddle (linked). */
export default async function BillingPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await pageStaff("/admin/billing");
  const q = billingQuery.parse(await searchParams);
  const r = await adminBilling(db, q);
  const s = r.summary;
  return (
    <Page title="Billing" intro={<>Paddle subscriptions of businesses. Refunds, credits and invoices are handled in the Paddle dashboard (link per row). Free months or manual Pro are on <Link href="/admin/business-plans" className="text-link">Plans &amp; sponsored</Link>.</>}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="MRR" value={fmtUsd(s.mrr)} hint={`ARR ${fmtUsd(s.arr)}`} />
        <Stat label="Paying businesses" value={fmtNum(s.live)} hint={`${s.monthly} monthly · ${s.yearly} yearly`} href="/admin/billing?status=live" />
        <Stat label="Past due" value={fmtNum(s.byStatus.PAST_DUE ?? 0)} tone={(s.byStatus.PAST_DUE ?? 0) ? "danger" : undefined} href="/admin/billing?status=PAST_DUE" />
        <Stat label="Unfinished checkouts" value={fmtNum(s.byStatus.CHECKOUT_STARTED ?? 0)} href="/admin/billing?status=CHECKOUT_STARTED" />
      </div>
      <Filters action="/admin/billing">
        <Field label="Status">
          <select name="status" defaultValue={q.status ?? ""} className={input}>
            <option value="">All</option><option value="live">Paying (active, trial, past due)</option><option value="cancelling">Cancelling at period end</option>
            {["ACTIVE", "TRIALING", "PAST_DUE", "PAUSED", "CANCELED", "CHECKOUT_STARTED"].map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
      </Filters>
      <Table head={["Business", "Status", "Plan", "Period ends", "Cancels", "Started", "Paddle"]} empty={!r.items.length}>
        {r.items.map((b) => (
          <tr key={b.id}>
            <td className={td}><Link href={`/admin/sellers?q=${b.seller.slug}`} className="font-semibold text-link">{b.seller.name}</Link><span className="block text-xs text-text-muted">access {b.seller.plan}{b.seller.planUntil ? ` until ${fmtDate(b.seller.planUntil)}` : ""}</span></td>
            <td className={td}><Pill>{b.status}</Pill></td>
            <td className={td}>{b.planType ?? "—"}</td>
            <td className={td}>{fmtDate(b.currentPeriodEnd)}</td>
            <td className={td}>{b.cancelAt ? <span className="text-danger">{fmtDate(b.cancelAt)}</span> : "—"}</td>
            <td className={td}>{fmtDate(b.createdAt)}</td>
            <td className={td}>{b.paddleUrl ? <a href={b.paddleUrl} target="_blank" rel="noopener noreferrer" className="text-link">Open ↗</a> : <span className="text-text-muted">{b.provider}</span>}</td>
          </tr>
        ))}
      </Table>
      <Pager path="/admin/billing" params={{ status: q.status }} page={r.page} pageSize={r.pageSize} total={r.total} />
    </Page>
  );
}
