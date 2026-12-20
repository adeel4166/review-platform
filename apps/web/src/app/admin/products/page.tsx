import Link from "next/link";
import { db } from "@/server/db";
import { listCategories, productSearchQuery, searchProducts } from "@/server/admin/catalog";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { isAmazonLink, withAffiliateTag } from "@/server/pricing";
import { pageStaff } from "@/server/page-auth";
import { Field, Filters, Page, Pager, Pill, Table, fmtDate, input, td } from "@/components/admin/console/ui";
import { ProductAdminActions } from "@/components/admin/console/ProductAdminActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Products · Admin" };

/** Whole catalogue: fix names/brands/categories, take products down, and merge duplicates (reviews move, old URL redirects). */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await pageStaff("/admin/products");
  const q = productSearchQuery.parse(await searchParams);
  const [r, cats, tags] = await Promise.all([searchProducts(db, q), listCategories(db), effectiveAffiliateTags(db)]);
  const categories = cats.map((c) => ({ id: c.id, name: c.name }));
  /** What a shopper is sent to: host plus the Associates tag we add (or the seller's own tag already in the link). */
  const buy = (url: string | null) => {
    if (!url) return null;
    let host = url;
    try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* shown as typed */ }
    const tag = isAmazonLink(url) ? new URL(withAffiliateTag(url, tags)).searchParams.get("tag") : null;
    return { host, amazon: isAmazonLink(url), tag };
  };
  return (
    <Page title="Products" intro={<>Search the catalogue. New seller listings are approved in <Link href="/admin/product-approvals" className="text-link">Product approvals</Link>. Add many at once with <Link href="/admin/bulk-import" className="text-link">Bulk import</Link>; set the Amazon tags in <Link href="/admin/affiliate" className="text-link">Affiliate tags</Link>.</>}>
      <Filters action="/admin/products">
        <Field label="Search"><input name="q" defaultValue={q.q ?? ""} placeholder="name, brand, slug, GTIN, id" className={`${input} w-72`} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={q.status ?? ""} className={input}><option value="">Any</option>{["ACTIVE", "PENDING", "MERGED", "ARCHIVED", "REMOVED"].map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
      </Filters>
      <Table head={["Product", "Status", "Category", "Reviews", "Buy link", "Seller", "Actions"]} empty={!r.items.length}>
        {r.items.map((p) => (
          <tr key={p.id}>
            <td className={td}>
              <Link href={`/products/${p.slug}`} className="font-semibold text-link">{p.name}</Link>
              <span className="block text-xs text-text-muted">{p.brandName ? `${p.brandName} · ` : ""}{fmtDate(p.createdAt)} · <code>{p.id}</code></span>
            </td>
            <td className={td}><Pill>{p.status}</Pill>{p.mergedIntoId && <span className="block text-[11px] text-text-muted">→ {p.mergedIntoId}</span>}</td>
            <td className={td}>{p.category.name}</td>
            <td className={td}>{p.reviewCount}{p.ratingAverage !== null ? ` · ★ ${p.ratingAverage}` : ""}</td>
            <td className={td}>
              {(() => {
                const b = buy(p.purchaseUrl);
                if (!b) return <span className="text-text-muted">No link</span>;
                return (
                  <>
                    <span className="break-all text-xs">{b.host}</span>
                    {b.amazon && <span className={`block text-[11px] ${b.tag ? "text-success" : "text-warning"}`}>{b.tag ? `tag: ${b.tag}` : "no affiliate tag"}</span>}
                    {p.priceLabel && <span className="block text-[11px] text-text-muted">{p.priceLabel}</span>}
                  </>
                );
              })()}
            </td>
            <td className={td}>{p.seller ? <Link href={`/admin/sellers?q=${p.seller.slug}`} className="text-link">{p.seller.name}</Link> : "—"}</td>
            <td className={td}>{p.status !== "MERGED" && <ProductAdminActions product={{ id: p.id, name: p.name, brandName: p.brandName, categoryId: p.categoryId, status: p.status, purchaseUrl: p.purchaseUrl, priceLabel: p.priceLabel, reviewCount: p.reviewCount }} categories={categories} />}</td>
          </tr>
        ))}
      </Table>
      <Pager path="/admin/products" params={{ q: q.q, status: q.status }} page={r.page} pageSize={r.pageSize} total={r.total} />
    </Page>
  );
}
