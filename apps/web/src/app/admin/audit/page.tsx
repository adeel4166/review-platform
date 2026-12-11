import Link from "next/link";
import { db } from "@/server/db";
import { auditFilter, searchAudit } from "@/server/admin/audit";
import { pageStaff } from "@/server/page-auth";
import { Field, Filters, Page, Pager, Table, fmtDateTime, input, td } from "@/components/admin/console/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log · Admin" };

/** Who did what, when: every staff, system and AI action. Filterable and exportable to CSV. */
export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await pageStaff("/admin/audit");
  const sp = await searchParams;
  const f = auditFilter.parse(sp);
  const r = await searchAudit(db, f);
  const params = { action: f.action, actorId: f.actorId, actorType: f.actorType, entityType: f.entityType, entityId: f.entityId, from: f.from, to: f.to };
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  return (
    <Page title="Audit log" intro="Append-only record of actions. Filters combine; the action filter matches the start (e.g. “user.status”)."
      actions={<a href={`/api/admin/audit/export${qs ? `?${qs}` : ""}`} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold">Download CSV</a>}>
      <Filters action="/admin/audit">
        <Field label="Action starts with"><input name="action" defaultValue={f.action ?? ""} className={`${input} w-44`} placeholder="user.status" /></Field>
        <Field label="Actor type">
          <select name="actorType" defaultValue={f.actorType ?? ""} className={input}><option value="">Any</option>{["STAFF", "USER", "SYSTEM", "AI"].map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        <Field label="Actor id"><input name="actorId" defaultValue={f.actorId ?? ""} className={`${input} w-40`} /></Field>
        <Field label="Entity type"><input name="entityType" defaultValue={f.entityType ?? ""} className={`${input} w-32`} placeholder="User" /></Field>
        <Field label="Entity id"><input name="entityId" defaultValue={f.entityId ?? ""} className={`${input} w-40`} /></Field>
        <Field label="From"><input type="date" name="from" defaultValue={f.from ?? ""} className={input} /></Field>
        <Field label="To"><input type="date" name="to" defaultValue={f.to ?? ""} className={input} /></Field>
      </Filters>
      <Table head={["When (UTC)", "Actor", "Action", "Entity", "Details"]} empty={!r.items.length}>
        {r.items.map((a) => (
          <tr key={a.id}>
            <td className={`${td} whitespace-nowrap`}>{fmtDateTime(a.createdAt)}</td>
            <td className={td}>{a.actorId ? <Link href={`/admin/users/${a.actorId}`} className="text-link">{a.actorHandle ? `@${a.actorHandle}` : a.actorId}</Link> : "—"}<span className="block text-[11px] text-text-muted">{a.actorType}</span></td>
            <td className={td}><code className="text-xs">{a.action}</code></td>
            <td className={td}>{a.entityType}<span className="block break-all font-mono text-[11px] text-text-muted">{a.entityId}</span></td>
            <td className={`${td} max-w-96`}>{a.metadata ? <code className="block max-h-24 overflow-auto whitespace-pre-wrap break-all text-[11px] text-text-muted">{JSON.stringify(a.metadata)}</code> : "—"}</td>
          </tr>
        ))}
      </Table>
      <Pager path="/admin/audit" params={params} page={r.page} pageSize={r.pageSize} total={r.total} />
    </Page>
  );
}
