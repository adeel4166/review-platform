import Link from "next/link";
import { db } from "@/server/db";
import { searchSellers, sellerSearchQuery } from "@/server/admin/sellers";
import { pageStaff } from "@/server/page-auth";
import { Field, Filters, Page, Pager, Pill, Table, fmtDate, input, td } from "@/components/admin/console/ui";
import { SellerWarningButton } from "@/components/admin/console/SellerWarningButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sellers · Admin" };

export default async function AdminSellersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await pageStaff("/admin/sellers");
  const q = sellerSearchQuery.parse(await searchParams);
  const r = await searchSellers(db, q);
  return (
    <Page title="Sellers" intro={<>All businesses. A <strong>consumer warning</strong> is shown publicly on the business page (for bought reviews, pressured reviewers or report abuse). Suspensions and reply limits are in <Link href="/admin/enforcement" className="text-link">Enforcement</Link>.</>}>
      <Filters action="/admin/sellers">
        <Field label="Search"><input name="q" defaultValue={q.q ?? ""} placeholder="name, slug, id" className={`${input} w-64`} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={q.status ?? ""} className={input}><option value="">Any</option>{["UNVERIFIED", "PENDING_VERIFICATION", "VERIFIED", "SUSPENDED", "CLOSED"].map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" name="warned" value="1" defaultChecked={!!q.warned} />With warning</label>
      </Filters>
      <Table head={["Business", "Status", "Plan", "Products", "Members", "Warning", "Manage"]} empty={!r.items.length}>
        {r.items.map((s) => (
          <tr key={s.id}>
            <td className={td}>
              <Link href={`/admin/sellers/${s.id}`} className="font-semibold text-link">{s.name}</Link>
              <span className="block text-xs text-text-muted">{s.slug} · since {fmtDate(s.createdAt)} · trust {s.trustBand}</span>
            </td>
            <td className={td}><Pill>{s.status}</Pill></td>
            <td className={td}>{s.plan}{s.planUntil ? <span className="block text-xs text-text-muted">until {fmtDate(s.planUntil)}</span> : null}</td>
            <td className={td}>{s._count.products}</td>
            <td className={td}>{s._count.members}</td>
            <td className={`${td} max-w-72`}>
              {s.warningText && <p className="mb-1 text-xs text-danger">{s.warningText}</p>}
              <SellerWarningButton sellerId={s.id} name={s.name} current={s.warningText} />
            </td>
            <td className={td}><Link href={`/admin/sellers/${s.id}`} aria-label={`Open ${s.name}`} className="inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-semibold hover:bg-bg-subtle">Open →</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/admin/sellers" params={{ q: q.q, status: q.status, warned: q.warned }} page={r.page} pageSize={r.pageSize} total={r.total} />
    </Page>
  );
}
