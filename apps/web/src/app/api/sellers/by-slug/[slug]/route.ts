import { db } from "@/server/db";
import { handle, HttpError, json } from "@/server/http";
import { limitPublicRead } from "@/server/ratelimit";
import { getPublicSeller } from "@/server/seller-views";

export const runtime = "nodejs";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Public brand page (`/sellers/[slug]` on the web) for the mobile app: `{ seller: { id, slug, name, description, websiteUrl, status, verifiedDomain, products } }`. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    const slug = (await ctx.params).slug;
    const seller = slug.length <= 80 && SLUG.test(slug) ? await getPublicSeller(db, slug) : null;
    if (!seller) throw new HttpError(404, "not_found", "Seller not found");
    // Verification state must never be served stale (same reason as the web page's force-dynamic).
    return json({ seller }, 200, { "Cache-Control": "no-store" });
  });
}
