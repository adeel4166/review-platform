import type { MetadataRoute } from "next";
import { db } from "@/server/db";
import { siteUrl } from "@/server/seo";

export const dynamic = "force-dynamic";

const STATIC_PATHS = ["/", "/products", "/about", "/help", "/contact", "/terms", "/privacy", "/transparency", "/trust/how-reviews-work", "/trust/verified-purchases", "/sellers/new", "/business/pricing"];

/** Live sitemap: public pages, every ACTIVE product and every VERIFIED business page (capped well below the 50k-URL limit). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl() ?? "";
  const [products, sellers, categories] = await Promise.all([
    db.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 40_000 }).catch(() => []),
    db.seller.findMany({ where: { status: "VERIFIED" }, select: { slug: true, updatedAt: true }, take: 5_000 }).catch(() => []),
    db.category.findMany({ select: { slug: true } }).catch(() => []),
  ]);
  return [
    ...STATIC_PATHS.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "/" ? 1 : 0.5 })),
    ...categories.map((c) => ({ url: `${base}/products?category=${encodeURIComponent(c.slug)}`, changeFrequency: "daily" as const, priority: 0.6 })),
    ...products.map((p) => ({ url: `${base}/products/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "daily" as const, priority: 0.8 })),
    ...sellers.map((s) => ({ url: `${base}/sellers/${s.slug}`, lastModified: s.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
