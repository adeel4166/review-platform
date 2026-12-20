import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { MARKETPLACES, parseAmazonInput, productUrl, type MarketplaceCode } from "../product-import/amazon";
import { buildBuyerInsight, snapshotData, type BuyerInsight } from "../product-import/insight";
import { scrapeAmazonProduct } from "../product-import/scraper";
import { ImportError } from "../product-import/types";
import { staffAudit } from "./common";

/** "Check again": reads the Amazon page of a product once more and rebuilds its rating snapshot and buyer verdict. */
export async function refreshProductInsight(db: Db, actor: Actor, productId: string, deps = { scrape: scrapeAmazonProduct, build: buildBuyerInsight }) {
  const product = await db.product.findUnique({ where: { id: productId }, select: { externalUrl: true, purchaseUrl: true, externalInsight: true } });
  if (!product) throw new HttpError(404, "not_found", "Product not found");
  const parsed = parseAmazonInput(product.externalUrl ?? product.purchaseUrl ?? "");
  if (parsed.kind !== "asin") throw new HttpError(400, "not_amazon", "This product has no Amazon product link to check.");
  const marketplace: MarketplaceCode = parsed.marketplace ?? "US";

  let data;
  try {
    ({ data } = await deps.scrape(parsed.asin, marketplace));
  } catch (e) {
    if (e instanceof ImportError) throw new HttpError(e.status, e.code, e.message);
    throw e;
  }
  const now = systemClock.now();
  let insight = await deps.build(data, { geminiAllowed: true, now });
  // Never wipe good data with a blocked or empty page.
  if (data.rating === null || !insight) throw new HttpError(502, "no_rating", "Amazon did not show a rating on that page. Nothing was changed; try again later.");
  const old = product.externalInsight as BuyerInsight | null;
  if (insight.provider === "RULES" && old && old.provider !== "RULES") insight = old; // AI busy: keep the earlier written verdict

  await db.$transaction([
    db.product.update({
      where: { id: productId },
      data: snapshotData({ source: MARKETPLACES[marketplace].domain, url: productUrl(parsed.asin, marketplace), asin: parsed.asin, rating: data.rating, ratingCount: data.reviewCount, histogram: data.histogram, insight, fetchedAt: now.toISOString() }),
    }),
    db.auditLog.create({ data: staffAudit(actor, "product.insight_refresh", "Product", productId, { verdict: insight.verdict, score: insight.score, provider: insight.provider }) }),
  ]);
  return { verdict: insight.verdict, score: insight.score, provider: insight.provider, reviewsRead: insight.reviewsRead };
}
