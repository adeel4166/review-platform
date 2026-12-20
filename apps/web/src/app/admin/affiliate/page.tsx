import Link from "next/link";
import { db } from "@/server/db";
import { affiliateOverview } from "@/server/admin/affiliate";
import { pageStaff } from "@/server/page-auth";
import { Card, Page } from "@/components/admin/console/ui";
import { AffiliateTagsManager } from "@/components/admin/console/AffiliateTagsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Affiliate tags · Admin" };

/** Amazon Associates tags per storefront. The tag is added when a shopper clicks Buy, so one change updates every product. */
export default async function AffiliatePage() {
  await pageStaff("/admin/affiliate");
  const [overview, links] = await Promise.all([
    affiliateOverview(db),
    db.product.findMany({ where: { status: "ACTIVE", purchaseUrl: { contains: "amazon." } }, select: { purchaseUrl: true }, take: 20_000 }),
  ]);
  const hosts = links.map((l) => { try { return new URL(l.purchaseUrl ?? "").hostname.toLowerCase().replace(/^(www|smile|m)\./, ""); } catch { return ""; } });
  const rows = overview.map((o) => ({ ...o, products: hosts.filter((h) => h === o.domain).length }));
  const tagged = rows.filter((r) => r.effective).reduce((n, r) => n + r.products, 0);
  const total = rows.reduce((n, r) => n + r.products, 0);
  return (
    <Page
      title="Affiliate tags"
      intro={<>Your Amazon Associates tag per storefront. It is added to the buy link when a shopper clicks <b>Buy</b>, so a change here applies to every product at once. A link that already has a tag is never changed. Import settings tags are in <Link href="/admin/product-import" className="text-link">Product import</Link>; a tag set here wins over those.</>}
    >
      <Card><p className="text-sm text-text">{tagged} of {total} live Amazon products currently get one of your tags.</p></Card>
      <AffiliateTagsManager rows={rows} />
    </Page>
  );
}
