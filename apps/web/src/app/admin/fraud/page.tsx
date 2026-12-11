import Link from "next/link";
import { db } from "@/server/db";
import { FRAUD, newAccountReviews, reportMisuse, reviewBursts, sharedIpClusters, voteRings } from "@/server/admin/fraud";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Pill, Table, Tabs, fmtDate, td } from "@/components/admin/console/ui";
import { ClusterAction } from "@/components/admin/console/ClusterAction";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fraud center · Admin" };

const TABS = ["networks", "bursts", "new", "votes", "reports"] as const;
type Tab = (typeof TABS)[number];

function Accounts({ list }: { list: { id: string; handle: string; status: string; createdAt: Date }[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {list.map((u) => (
        <li key={u.id}><Link href={`/admin/users/${u.id}`} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${u.status === "ACTIVE" ? "border-border text-link" : "border-danger/30 text-danger line-through"}`} title={`joined ${fmtDate(u.createdAt)} · ${u.status}`}>@{u.handle}</Link></li>
      ))}
    </ul>
  );
}

/**
 * Fraud center: the signals Trustpilot-style platforms act on (shared networks, review bursts, brand-new reviewer accounts,
 * vote rings, report abuse). Signals are leads, not verdicts: open an account before acting; actions are audited.
 */
export default async function FraudPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await pageStaff("/admin/fraud");
  const raw = (await searchParams).tab;
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? "") ? (raw as Tab) : "networks";
  return (
    <Page title="Fraud center" intro="Leads for fake-review rings and abuse. Each signal explains why it is listed. Check an account before suspending; every action is audited.">
      <Tabs path="/admin/fraud" current={tab} tabs={[["networks", "Shared networks"], ["bursts", "Review bursts"], ["new", "New-account reviews"], ["votes", "Vote rings"], ["reports", "Report abuse"]]} />
      {tab === "networks" && <Networks />}
      {tab === "bursts" && <Bursts />}
      {tab === "new" && <NewAccounts />}
      {tab === "votes" && <Votes />}
      {tab === "reports" && <Reports />}
    </Page>
  );
}

async function Networks() {
  const rows = await sharedIpClusters(db);
  return (
    <Card title={`${FRAUD.ipMinAccounts}+ accounts signed in from one network (last 30 days)`}>
      <p className="mb-3 text-sm text-text-muted">Families, offices and mobile carriers can share a network, so look at the accounts&apos; reviews first. Networks are shown as a short hash, never a raw IP.</p>
      <Table head={["Network", "Accounts", "Action"]} empty={!rows.length}>
        {rows.map((c) => (
          <tr key={c.network}>
            <td className={`${td} font-mono text-xs`}>{c.network}</td>
            <td className={td}><p className="mb-1 text-xs text-text-muted">{c.accounts.length} accounts</p><Accounts list={c.accounts} /></td>
            <td className={td}><ClusterAction userIds={c.accounts.filter((a) => a.status === "ACTIVE").map((a) => a.id)} label={`network ${c.network}`} /></td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

async function Bursts() {
  const rows = await reviewBursts(db);
  return (
    <Card title={`Products with ${FRAUD.burstMin}+ reviews in ${FRAUD.burstWindowH} h`}>
      <Table head={["Product", "Last 24 h", "Daily average (30 d)", "×"]} empty={!rows.length}>
        {rows.map((p) => (
          <tr key={p.productId}>
            <td className={td}><Link href={`/products/${p.slug}`} className="font-semibold text-link">{p.name}</Link><Link href={`/admin/moderation`} className="ms-2 text-xs text-text-muted">open queue</Link></td>
            <td className={td}>{p.last24h}</td><td className={td}>{p.dailyAvg}</td>
            <td className={td}>{p.factor === null ? <Pill tone="PENDING">new spike</Pill> : p.factor >= 5 ? <Pill tone="BANNED">{`${p.factor}×`}</Pill> : `${p.factor}×`}</td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

async function NewAccounts() {
  const rows = await newAccountReviews(db);
  return (
    <Card title={`Products with ${FRAUD.newAccountMinReviews}+ reviews from accounts ≤${FRAUD.newAccountDays} days old (last 14 days)`}>
      <Table head={["Product", "Reviews", "Avg rating", "Authors", "Action"]} empty={!rows.length}>
        {rows.map((p) => (
          <tr key={p.productId}>
            <td className={td}><Link href={`/products/${p.slug}`} className="font-semibold text-link">{p.name}</Link></td>
            <td className={td}>{p.reviews}</td>
            <td className={td}>{p.avgRating >= 4.5 || p.avgRating <= 1.5 ? <Pill tone="BANNED">{String(p.avgRating)}</Pill> : p.avgRating}</td>
            <td className={td}><Accounts list={p.authors} /></td>
            <td className={td}><ClusterAction userIds={[...new Set(p.authors.filter((a) => a.status === "ACTIVE").map((a) => a.id))]} label={`authors on ${p.name}`} /></td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

async function Votes() {
  const rows = await voteRings(db);
  return (
    <Card title={`${FRAUD.voteMinVoters}+ voters on one network (helpful votes, last 30 days)`}>
      <Table head={["Network", "Votes", "Voters", "Action"]} empty={!rows.length}>
        {rows.map((r) => (
          <tr key={r.network}>
            <td className={`${td} font-mono text-xs`}>{r.network}</td><td className={td}>{r.votes}</td>
            <td className={td}><Accounts list={r.voters} /></td>
            <td className={td}><ClusterAction userIds={r.voters.filter((a) => a.status === "ACTIVE").map((a) => a.id)} label={`voters on ${r.network}`} /></td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

async function Reports() {
  const rows = await reportMisuse(db);
  return (
    <Card title={`Accounts with ${FRAUD.reporterMinReports}+ review reports, ≥${FRAUD.reporterBadRate * 100}% unfounded (last 90 days)`}>
      <p className="mb-3 text-sm text-text-muted">Business members who mostly report critical reviews are abusing the report button: consider a public consumer warning on their business (Sellers page).</p>
      <Table head={["Account", "Reports", "Unfounded", "Upheld", "Business"]} empty={!rows.length}>
        {rows.map((r) => (
          <tr key={r.user!.id}>
            <td className={td}><Link href={`/admin/users/${r.user!.id}`} className="font-semibold text-link">@{r.user!.handle}</Link></td>
            <td className={td}>{r.total}</td><td className={td}><Pill tone="BANNED">{`${r.badRate}%`}</Pill></td><td className={td}>{r.upheld}</td>
            <td className={td}>{r.sellers.length ? r.sellers.map((s) => <Link key={s.id} href={`/admin/sellers?q=${s.slug}`} className="me-2 text-link">{s.name}</Link>) : <span className="text-text-muted">—</span>}</td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
