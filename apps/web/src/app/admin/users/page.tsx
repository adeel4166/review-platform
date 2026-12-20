import Link from "next/link";
import { db } from "@/server/db";
import { USER_STATUSES, searchUsers, userSearchQuery } from "@/server/admin/users";
import { pageStaff } from "@/server/page-auth";
import { Field, Filters, Page, Pager, Pill, Table, fmtDate, input, td } from "@/components/admin/console/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users · Admin" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await pageStaff("/admin/users");
  const sp = await searchParams;
  const q = userSearchQuery.parse(sp);
  const r = await searchUsers(db, q);
  return (
    <Page title="Users" intro="Search any account by email, @username, name or id. Press Open to see everything a user posted, edit their profile, delete content, suspend or ban.">
      <Filters action="/admin/users">
        <Field label="Search"><input name="q" defaultValue={q.q ?? ""} placeholder="email, @username, name, id" className={`${input} w-72`} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={q.status ?? ""} className={input}><option value="">Any</option>{USER_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" name="staff" value="1" defaultChecked={!!q.staff} />Staff only</label>
      </Filters>
      <Table head={["User", "Email", "Status", "Trust", "Joined", "Last login", "Manage"]} empty={!r.items.length}>
        {r.items.map((u) => (
          <tr key={u.id}>
            <td className={td}>
              <Link href={`/admin/users/${u.id}`} className="font-semibold text-link">{u.displayName}</Link>
              <span className="block text-xs text-text-muted">@{u.handle}{u.roles.length ? ` · ${u.roles.map((x) => x.role).join(", ")}` : ""}</span>
            </td>
            <td className={`${td} break-all`}>{u.email}</td>
            <td className={td}><Pill>{u.status}</Pill></td>
            <td className={td}>{u.trustBand}</td>
            <td className={td}>{fmtDate(u.createdAt)}</td>
            <td className={td}>{fmtDate(u.lastLoginAt)}</td>
            <td className={td}><Link href={`/admin/users/${u.id}`} aria-label={`Open ${u.displayName}`} className="inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-semibold hover:bg-bg-subtle">Open →</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/admin/users" params={{ q: q.q, status: q.status, staff: q.staff }} page={r.page} pageSize={r.pageSize} total={r.total} />
    </Page>
  );
}
