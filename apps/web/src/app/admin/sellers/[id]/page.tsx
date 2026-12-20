import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getSellerDetail } from "@/server/admin/detail";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Pill, Stat, Table, Tabs, fmtDate, td } from "@/components/admin/console/ui";
import { EditProfile } from "@/components/admin/console/Moderate";
import { PenaltyList, ReviewList, TextList } from "@/components/admin/console/content";
import { SellerWarningButton } from "@/components/admin/console/SellerWarningButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller · Admin" };

const TABS = ["overview", "products", "reviews", "replies", "members", "penalties"] as const;

export default async function AdminSellerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await pageStaff("/admin/sellers");
  const id = (await params).id;
  const d = await getSellerDetail(db, id);
  if (!d) notFound();
  const s = d.seller;
  const asked = (await searchParams).tab;
  const tab = TABS.find((x) => x === asked) ?? "overview";

  return (
    <Page
      title="Business profile"
      intro={<Link href="/admin/sellers" className="text-link">← All sellers</Link>}
      actions={<Link href={`/sellers/${s.slug}`} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold">View public page</Link>}
    >
      <Card>
        <h2 className="text-lg font-bold">{s.name}</h2>
        <p className="text-sm text-text-muted">{s.slug} · since {fmtDate(s.createdAt)}{s.countryCode ? ` · ${s.countryCode}` : ""}{s.verifiedDomain ? ` · ${s.verifiedDomain}` : ""}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Pill>{s.status}</Pill><Pill tone="x">{`trust ${s.trustBand}`}</Pill>
          <Pill tone="x">{`${s.plan}${s.planUntil ? ` until ${fmtDate(s.planUntil)}` : ""}`}</Pill>
        </div>
        {s.warningText && <p className="mt-3 rounded-md bg-danger/10 p-3 text-sm text-danger">Public warning since {fmtDate(s.warningAt)}: {s.warningText}</p>}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Products" value={s._count.products} href={`/admin/sellers/${id}?tab=products`} />
        <Stat label="Team members" value={s._count.members} href={`/admin/sellers/${id}?tab=members`} />
        <Stat label="Recent reviews" value={d.reviews.length} href={`/admin/sellers/${id}?tab=reviews`} />
        <Stat label="Running penalties" value={d.actions.filter((a) => a.status === "ACTIVE").length} href={`/admin/sellers/${id}?tab=penalties`} />
      </div>

      <Tabs path={`/admin/sellers/${id}`} current={tab} tabs={[
        ["overview", "Manage"], ["products", "Products", d.products.length], ["reviews", "Reviews", d.reviews.length],
        ["replies", "Replies", d.replies.length], ["members", "Team", d.members.length], ["penalties", "Penalties", d.actions.length],
      ]} />

      {tab === "overview" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Edit business">
            <EditProfile path={`/api/admin/sellers/${s.id}`} fields={[
              { name: "name", label: "Business name", value: s.name, max: 120 },
              { name: "description", label: "About", value: s.description, multiline: true, max: 2000 },
              { name: "websiteUrl", label: "Website (https://…)", value: s.websiteUrl, max: 2048 },
              { name: "contactEmail", label: "Public email", value: s.contactEmail, max: 254 },
              { name: "contactPhone", label: "Public phone", value: s.contactPhone, max: 32 },
              { name: "whatsapp", label: "WhatsApp", value: s.whatsapp, max: 32 },
            ]} />
          </Card>
          <div className="space-y-4">
            <Card title="Public warning">
              <p className="mb-3 text-sm text-text-muted">Shown to every visitor on the business page. Use it for bought reviews, pressure on reviewers or report abuse.</p>
              <SellerWarningButton sellerId={s.id} name={s.name} current={s.warningText} />
            </Card>
            <Card title="Penalties">
              <p className="mb-3 text-sm text-text-muted">Suspend the business or stop its replies from the Enforcement page.</p>
              <Link href="/admin/enforcement" className="text-sm font-semibold text-link">Open Enforcement →</Link>
            </Card>
          </div>
        </div>
      )}
      {tab === "products" && (
        <Table head={["Product", "Status", "Reviews", "Buy clicks", "Added"]} empty={!d.products.length}>
          {d.products.map((p) => (
            <tr key={p.id}>
              <td className={td}><Link href={`/products/${p.slug}`} className="font-semibold text-link">{p.name}</Link></td>
              <td className={td}><Pill>{p.status}</Pill></td>
              <td className={td}>{p._count.reviews}</td>
              <td className={td}>{p.outboundClicks}</td>
              <td className={td}>{fmtDate(p.createdAt)}</td>
            </tr>
          ))}
        </Table>
      )}
      {tab === "products" && <p className="text-sm text-text-muted">To edit a link or price, or delete a product, use <Link href="/admin/products" className="text-link">Products</Link>.</p>}
      {tab === "reviews" && <Card title="Latest reviews on their products"><ReviewList items={d.reviews} showAuthor /></Card>}
      {tab === "replies" && <Card title="Latest replies from this business"><TextList kind="reply" items={d.replies} /></Card>}
      {tab === "members" && (
        <Table head={["Person", "Email", "Role", "Account"]} empty={!d.members.length}>
          {d.members.map((m) => (
            <tr key={m.user.id}>
              <td className={td}><Link href={`/admin/users/${m.user.id}`} className="font-semibold text-link">{m.user.displayName}</Link><span className="block text-xs text-text-muted">@{m.user.handle}</span></td>
              <td className={`${td} break-all`}>{m.user.email}</td>
              <td className={td}>{m.role}</td>
              <td className={td}><Pill>{m.user.status}</Pill></td>
            </tr>
          ))}
        </Table>
      )}
      {tab === "penalties" && <Card title="Penalties on this business"><PenaltyList items={d.actions} sellerId={s.id} /></Card>}
    </Page>
  );
}
