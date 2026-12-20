import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getUserDetail } from "@/server/admin/users";
import { getUserContent } from "@/server/admin/detail";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Pill, Stat, Table, Tabs, fmtDate, fmtDateTime, td } from "@/components/admin/console/ui";
import { UserStatusPanel } from "@/components/admin/console/UserStatusPanel";
import { EditProfile } from "@/components/admin/console/Moderate";
import { PenaltyList, PostList, ReviewList, TextList } from "@/components/admin/console/content";

export const dynamic = "force-dynamic";
export const metadata = { title: "User · Admin" };

const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);
const list = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(" · ") || "none";
const TABS = ["overview", "reviews", "posts", "comments", "penalties", "security"] as const;

export default async function AdminUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await pageStaff("/admin/users");
  const id = (await params).id;
  const d = await getUserDetail(db, id);
  if (!d) notFound();
  const c = await getUserContent(db, id);
  const u = d.user;
  const asked = (await searchParams).tab;
  const tab = TABS.find((x) => x === asked) ?? "overview";
  const upheld = d.reportsFiled.ACTION_TAKEN ?? 0;
  const unfounded = (d.reportsFiled.REJECTED ?? 0) + (d.reportsFiled.NO_ACTION ?? 0);
  const locked = u.roles.includes("SUPER_ADMIN") || (u.roles.length > 0 && me.role !== "super_admin");

  return (
    <Page
      title="User profile"
      intro={<Link href="/admin/users" className="text-link">← All users</Link>}
      actions={<Link href={`/u/${u.handle}`} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold">View public profile</Link>}
    >
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          {c.avatarUrl
            ? <img src={c.avatarUrl} alt="" className="size-16 rounded-full object-cover" />
            : <span aria-hidden className="flex size-16 items-center justify-center rounded-full bg-primary-subtle text-2xl font-bold">{u.displayName.slice(0, 1).toUpperCase()}</span>}
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">{u.displayName}</h2>
            <p className="break-all text-sm text-text-muted">@{u.handle} · {u.email}</p>
            <p className="text-sm text-text-muted">Member since {fmtDate(u.createdAt)} · last login {fmtDate(u.lastLoginAt)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Pill>{u.status}</Pill>
              <Pill tone="x">{`trust ${u.trustBand}`}</Pill>
              <Pill tone={u.emailVerifiedAt ? "ACTIVE" : "PENDING"}>{u.emailVerifiedAt ? "email verified" : "email not verified"}</Pill>
              <Pill tone="x">{u.twoFactor ? "2FA on" : "2FA off"}</Pill>
              {u.roles.map((r) => <Pill key={r} tone="PENDING">{r}</Pill>)}
            </div>
          </div>
        </div>
        {u.bio && <p className="mt-3 text-sm">{u.bio}</p>}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Reviews" value={sum(d.reviews)} hint={list(d.reviews)} href={`/admin/users/${id}?tab=reviews`} />
        <Stat label="Posts & reels" value={sum(d.posts)} hint={list(d.posts)} href={`/admin/users/${id}?tab=posts`} />
        <Stat label="Reports filed" value={sum(d.reportsFiled)} hint={`${upheld} upheld · ${unfounded} unfounded`} tone={sum(d.reportsFiled) >= 5 && unfounded / sum(d.reportsFiled) >= 0.7 ? "danger" : undefined} />
        <Stat label="Reports against reviews" value={d.reportsAgainst} />
      </div>

      <Tabs path={`/admin/users/${id}`} current={tab} tabs={[
        ["overview", "Manage"], ["reviews", "Reviews", c.reviews.length], ["posts", "Posts & reels", c.posts.length],
        ["comments", "Comments", c.comments.length], ["penalties", "Penalties", c.actions.length], ["security", "Security"],
      ]} />

      {tab === "overview" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Edit profile">
            {locked && me.id !== u.id
              ? <p className="text-sm text-text-muted">Only a super admin can change a staff account.</p>
              : <EditProfile path={`/api/admin/users/${u.id}`} avatarKept={!!c.avatarUrl} fields={[
                { name: "displayName", label: "Name", value: u.displayName, max: 64 },
                { name: "bio", label: "Bio", value: u.bio, multiline: true, max: 500 },
              ]} />}
          </Card>
          <div className="space-y-4">
            <UserStatusPanel userId={u.id} status={u.status} self={me.id === u.id} protectedStaff={locked} />
            <Card title="Businesses">
              {d.sellers.length
                ? <ul className="space-y-1 text-sm">{d.sellers.map((s) => <li key={s.seller.id}><Link href={`/admin/sellers/${s.seller.id}`} className="text-link">{s.seller.name}</Link> <span className="text-text-muted">· {s.role}</span></li>)}</ul>
                : <p className="text-sm text-text-muted">Not a member of any business.</p>}
            </Card>
          </div>
        </div>
      )}
      {tab === "reviews" && <Card title="Latest reviews"><ReviewList items={c.reviews} /></Card>}
      {tab === "posts" && <Card title="Latest posts and reels"><PostList items={c.posts} /></Card>}
      {tab === "comments" && <Card title="Latest comments"><TextList kind="comment" items={c.comments} /></Card>}
      {tab === "penalties" && (
        <Card title="Penalties on this account" actions={<Link href="/admin/enforcement" className="text-xs font-semibold text-link">Give a penalty →</Link>}>
          <PenaltyList items={c.actions} userId={u.id} />
        </Card>
      )}
      {tab === "security" && (
        <div className="space-y-4">
          <Card title={`Other accounts on the same network (${d.linked.length})`}>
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
          <Card title="Recent sign-ins">
            <Table head={["Started", "Last seen", "Device", "State"]} empty={!d.sessions.length}>
              {d.sessions.map((s) => (
                <tr key={s.id}>
                  <td className={td}>{fmtDateTime(s.createdAt)}</td><td className={td}>{fmtDateTime(s.lastSeenAt)}</td>
                  <td className={`${td} max-w-64 truncate text-xs`} title={s.userAgent ?? ""}>{s.userAgent ?? "—"}</td>
                  <td className={td}>{s.revokedAt ? "signed out" : "active"}</td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Staff actions on this account" actions={<Link href={`/admin/audit?entityId=${u.id}`} className="text-xs font-semibold text-link">Full log →</Link>}>
            {d.audit.length
              ? <ul className="space-y-1 text-sm">{d.audit.map((a) => <li key={a.id}><span className="text-text-muted">{fmtDateTime(a.createdAt)}</span> · <code className="text-xs">{a.action}</code></li>)}</ul>
              : <p className="text-sm text-text-muted">No staff actions yet.</p>}
          </Card>
        </div>
      )}
    </Page>
  );
}
