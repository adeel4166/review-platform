import { db } from "@/server/db";
import { pageStaff } from "@/server/page-auth";
import { Page } from "@/components/admin/console/ui";
import { BulkImport } from "@/components/admin/console/BulkImport";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bulk import · Admin" };

/** Add many Amazon products at once: paste ASINs or links, check the details, publish under one seller. */
export default async function BulkImportPage({ searchParams }: { searchParams: Promise<{ asins?: string | string[] }> }) {
  await pageStaff("/admin/bulk-import");
  const { asins } = await searchParams;
  const initialText = typeof asins === "string" ? asins.slice(0, 2000).split(",").filter((a) => /^[A-Z0-9]{10}$/.test(a)).join("\n") : "";
  const sellers = await db.seller.findMany({ orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, status: true } });
  return (
    <Page title="Bulk import" intro="Paste a list of Amazon ASINs or product links. Each product is fetched with its photos, specs and rating, you fix anything that looks wrong, and the good ones are published under the seller you pick. Fetching uses the same Amazon providers and AI limits as the single import.">
      {sellers.length === 0
        ? <p className="rounded-lg bg-surface p-4 text-sm text-text-muted shadow-sm">Create a seller first: products are always listed under a seller.</p>
        : <BulkImport initialText={initialText} sellers={sellers.map((s) => ({ id: s.id, name: s.name, status: String(s.status) }))} />}
    </Page>
  );
}
