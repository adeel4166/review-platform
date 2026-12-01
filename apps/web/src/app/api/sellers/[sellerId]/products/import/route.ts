import { z } from "zod";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireUser } from "@/server/session";
import { authorizeSellerProducts } from "@/server/seller-products";
import { MARKETPLACE_CODES } from "@/server/product-import/amazon";
import { importAmazonProduct } from "@/server/product-import/service";
import { ImportError } from "@/server/product-import/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const body = z.object({
  input: z.string().trim().min(1, "Paste an Amazon link or ASIN").max(2000),
  marketplace: z.enum(MARKETPLACE_CODES as [string, ...string[]]).default("US"),
});

/**
 * Seller "Import from Amazon" preview: returns an editable product draft (name, copy, price, images, specs).
 * Same authorization as product creation (authorizeSellerProducts). Publishes nothing.
 */
export async function POST(req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId } = await params;

    await authorizeSellerProducts(db, actor, sellerId);

    const input = body.parse(await readJson(req));
    try {
      const draft = await importAmazonProduct(db, {
        sellerId,
        userId: actor.id,
        input: input.input,
        marketplace: input.marketplace as (typeof MARKETPLACE_CODES)[number],
      });
      return json(draft);
    } catch (e) {
      if (e instanceof ImportError) throw new HttpError(e.status, e.code, e.message);
      throw e;
    }
  });
}
