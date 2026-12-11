import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getUserDetail } from "@/server/admin/users";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Pill, Stat, Table, fmtDate, fmtDateTime, td } from "@/components/admin/console/ui";
import { UserStatusPanel } from "@/components/admin/console/UserStatusPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "User · Admin" };

const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);
const list = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(" · ") || "none";

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await pageStaff("/admin/users");
  const d = await getUserDetail(db, (await params).id);
  if (!d) notFound();
  const u = d.user;
  const upheld = d.reportsFiled.ACTION_TAKEN ?? 0;
  const unfounded = (d.reportsFiled.REJECTED ?? 0) + (d.reportsFiled.NO_ACTION ?? 0);
  return (
    <Page
      title={u.displayName}
      intro={<>@{u.handle} · {u.email} · joined {fmtDate(u.createdAt)} · id <code className="text-xs">{u.id}</code></>}
      actions={<Link href={`/u/${u.handle}`} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold">Public profile</Link>}
    >
      <div className="flex flex-wrap gap-2">
        <Pill>{u.status}</Pill><Pill tone="x">{`trust ${u.trustBand}${u.trustScore !== null ? ` (${u.trustScore})` : ""}`}</Pill>
        <Pill tone={u.emailVerifiedAt ? "ACTIVE" : "PENDING"}>{u.emailVerifiedAt ? "email verified" : "email not verified"}</Pill>
        <Pill tone="x">{u.twoFactor ? "2FA on" : "2FA off"}</Pill>
        {u.roles.map((r) => <Pill key={r} tone="PENDING">{r}</Pill>)}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Reviews" value={sum(d.reviews)} hint={list(d.reviews)} />
        <Stat label="Posts & reels" value={sum(d.posts)} hint={list(d.posts)} />
        <Stat label="Reports filed" value={sum(d.reportsFiled)} hint={`${upheld} upheld · ${unfounded} unfounded`} tone={sum(d.reportsFiled) >= 5 && unfounded / sum(d.reportsFiled) >= 0.7 ? "danger" : undefined} />
        <Stat label="Reports against reviews" value={d.reportsAgainst} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title={`Accounts on the same networks (${d.linked.length})`}>
            {d.linked.length ? (
              <ul className="divide-y divide-border text-sm">
                {d.linked.map((l) => (
                  <li key={l.id} className="flex items-center justify-between py-2">
                    <Link href={`/admin/users/${l.id}`} className="font-medium text-link">{l.displayName} <span className="text-text-muted">@{l.handle}</span></Link>
                    <span className="flex items-center gap-2 text-xs text-text-muted">joined {fmtDate(l.createdAt)} <Pill>{l.status}</Pill></span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-text-muted">No other account signed in from this user&apos;s networks in the last 90 days.</p>}
          </Card>
          <Card title="Recent sessions">
            <Table head={["Started", "Last seen", "Network", "Device", "State"]} empty={!d.sessions.length}>
              {d.sessions.map((s) => (
                <tr key={s.id}>
                  <td className={td}>{fmtDateTime(s.createdAt)}</td><td className={td}>{fmtDateTime(s.lastSeenAt)}</td>
                  <td className={`${td} font-mono text-xs`}>{s.ipHash ?? "—"}</td>
                  <td className={`${td} max-w-64 truncate text-xs`} title={s.userAgent ?? ""}>{s.userAgent ?? "—"}</td>
                  <td className={td}>{s.revokedAt ? `revoked (${s.revokeReason ?? "—"})` : "active"}</td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Audit trail for this user" actions={<Link href={`/admin/audit?entityId=${u.id}`} className="text-xs font-semibold text-link">Full log →</Link>}>
            {d.audit.length ? (
              <ul className="space-y-1 text-sm">
                {d.audit.map((a) => <li key={a.id}><span className="text-text-muted">{fmtDateTime(a.createdAt)}</span> · <code className="text-xs">{a.action}</code></li>)}
              </ul>
            ) : <p className="text-sm text-text-muted">No staff actions on this account yet.</p>}
          </Card>
        </div>
        <div className="space-y-4">
          <UserStatusPanel userId={u.id} status={u.status} self={me.id === u.id} protectedStaff={u.roles.includes("SUPER_ADMIN") || (u.roles.length > 0 && me.role !== "super_admin")} />
          <Card title="Businesses">
            {d.sellers.length ? (
              <ul className="space-y-1 text-sm">{d.sellers.map((s) => <li key={s.seller.id}><Link href={`/admin/sellers?q=${s.seller.slug}`} className="text-link">{s.seller.name}</Link> <span className="text-text-muted">· {s.role}</span></li>)}</ul>
            ) : <p className="text-sm text-text-muted">Not a member of any business.</p>}
          </Card>
          <Card title="Other tools">
            <ul className="space-y-1 text-sm">
              <li><Link href="/admin/enforcement" className="text-link">Restrict replies (enforcement)</Link></li>
              <li><Link href={`/admin/audit?actorId=${u.id}`} className="text-link">Actions done by this user</Link></li>
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  );
}
