import { db } from "@/server/db";
import { handle, HttpError, json } from "@/server/http";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { withAffiliateTag } from "@/server/pricing";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { searchStore } from "@/server/find/store-search";

/** Store results of the Price Finder for the app (public). Same cache, limit and affiliate tags as the /find page. */
export async function GET(req: Request) {
  return handle(async () => {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    if (!q) throw new HttpError(400, "validation_error", "Please type what you are looking for.");
    const store = url.searchParams.get("store") === "walmart" ? "walmart" : "amazon";
    const result = await searchStore(db, store, q, { allow: () => limitStoreSearch(hashIp(ipOf(req))) });
    const tags = await effectiveAffiliateTags(db).catch(() => new Map<string, string>());
    const items = result.items.map((i) => ({ ...i, buyUrl: store === "amazon" ? withAffiliateTag(`https://www.amazon.com/dp/${i.asin}`, tags) : i.url! }));
    return json({ store, items, unavailable: result.unavailable ?? null });
  });
}
