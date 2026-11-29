import { NextResponse } from "next/server";
import { db } from "@/server/db";

export const runtime = "nodejs";

/**
 * Outbound Buy-Link Redirect & Click Tracker:
 * Increments Product.outboundClicks in MySQL and redirects the buyer straight to the seller's external store
 * (Amazon, Walmart, Shopify, Daraz, Official Store, etc.).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await db.product.findFirst({
    where: { id, status: "ACTIVE" },
    select: { id: true, slug: true, purchaseUrl: true },
  });
  if (!product || !product.purchaseUrl || !/^https?:\/\//i.test(product.purchaseUrl)) {
    return NextResponse.json({ error: { code: "not_found", message: "Purchase link not available" } }, { status: 404 });
  }
  await db.product.update({ where: { id: product.id }, data: { outboundClicks: { increment: 1 } } }).catch(() => undefined);
  return NextResponse.redirect(product.purchaseUrl, { status: 302 });
}
