import { z } from "zod";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { authorizeSellerProducts } from "@/server/seller-products";
import { MARKETPLACE_CODES } from "@/server/product-import/amazon";
import { importAmazonProduct } from "@/server/product-import/service";
import { ImportError } from "@/server/product-import/types";
import { listingQuality } from "@/server/product-listing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const body = z.object({
  sellerId: z.string().min(1).max(64),
  input: z.string().trim().min(1, "Paste an Amazon link or ASIN").max(2000),
  marketplace: z.enum(MARKETPLACE_CODES as [string, ...string[]]).default("US"),
}).strict();

/**
 * Admin bulk import, one product per call (the page loops, so no request runs long): returns an editable draft plus its listing
 * quality score and publishes nothing. Same fetch + AI path as the seller import, without the per-seller daily limit.
 * Publishing goes through the normal seller product API, so every rule there (links, GTIN, photos, audit) still applies.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    const input = body.parse(await readJson(req));
    await authorizeSellerProducts(db, actor, input.sellerId);
    try {
      const draft = await importAmazonProduct(db, {
        sellerId: input.sellerId,
        userId: actor.id,
        input: input.input,
        marketplace: input.marketplace as (typeof MARKETPLACE_CODES)[number],
        skipQuota: true,
      });
      const quality = listingQuality({
        name: draft.name,
        description: draft.description,
        photos: draft.images.length,
        specs: Object.keys(draft.specs).length,
        price: !!draft.priceLabel,
        buyLink: !!draft.purchaseUrl,
        category: !!draft.categoryName,
        gtin: false,
      });
      return json({ draft, quality: quality.score });
    } catch (e) {
      if (e instanceof ImportError) throw new HttpError(e.status, e.code, e.message);
      throw e;
    }
  });
}
