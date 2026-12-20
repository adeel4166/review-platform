import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { handle } from "@/server/http";
import { isBotUserAgent, safeStoreUrl } from "@/server/outbound";
import { withAffiliateTag } from "@/server/pricing";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { isFirstClick } from "@/server/ratelimit";
import { recordClickDay } from "@/server/business-plans";

export const runtime = "nodejs";

/**
 * Outbound Buy-Link Redirect & Click Tracker:
 * Redirects the buyer to the seller's external store (Amazon, Walmart, Shopify, Daraz, Official Store, etc.). The stored link is
 * re-checked at redirect time (links saved before the safety rules, or edited directly in the DB, never redirect anywhere unsafe).
 * Product.outboundClicks counts shoppers, not traffic: bots/link previews are skipped and each visitor counts once per hour.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(() => redirectToStore(req, params));
}

async function redirectToStore(req: Request, params: Promise<{ id: string }>): Promise<Response> {
  const { id } = await params;
  const product = await db.product.findFirst({
    where: { id, status: "ACTIVE" },
    select: { id: true, slug: true, purchaseUrl: true },
  });
  const target = product?.purchaseUrl ? safeStoreUrl(product.purchaseUrl) : null;
  if (!product || !target) {
    return NextResponse.json({ error: { code: "not_found", message: "Purchase link not available" } }, { status: 404 });
  }
  if (!isBotUserAgent(req.headers.get("user-agent")) && (await isFirstClick(req, product.id))) {
    await db.product.update({ where: { id: product.id }, data: { outboundClicks: { increment: 1 } } }).catch(() => undefined);
    await recordClickDay(db, product.id);
  }
  // Our Associates tag goes on Amazon links that have none (disclosed on the product page next to the buy button).
  return NextResponse.redirect(withAffiliateTag(target.toString(), await effectiveAffiliateTags(db)), { status: 302 });
}
