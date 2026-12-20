import type { Db } from "../db";
import { withAffiliateTag, type TagSource } from "../pricing";
import { ruleScore } from "../product-import/insight";
import type { CompareFacts } from "../compare-advice";
import type { StoreProduct } from "./item";
import type { Store } from "./store-search";
import { findCachedItem, isStoreId } from "./walmart-item";

export interface Picked { id: string; name: string; image: string | null; detailHref: string; specs: Record<string, unknown> | null; facts: CompareFacts; bought: string | null }

/** `p=store|id|search` values, at most four distinct ones. */
export function parsePicks(raw: string | string[] | undefined): { store: Store; id: string; q: string }[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : raw ? [raw] : []).flatMap((v) => {
    const [store, id, ...rest] = v.split("|");
    if ((store !== "amazon" && store !== "walmart") || !id || !isStoreId(id) || seen.has(`${store}:${id}`)) return [];
    seen.add(`${store}:${id}`);
    return [{ store: store as Store, id, q: rest.join("|").slice(0, 100) }];
  }).slice(0, 4);
}

/** Everything comes from what is already cached, so comparing costs no store credits. */
export async function loadPicked(db: Db, picks: ReturnType<typeof parsePicks>, tags: TagSource): Promise<Picked[]> {
  const rows = await Promise.all(picks.map(async ({ store, id, q }) => {
    const card = await findCachedItem(db, store, q, id);
    if (!card) return null;
    const detail = await db.storeSearch.findUnique({ where: { store_queryKey: { store: store === "amazon" ? "az-item2" : "wm-item", queryKey: id } } });
    const d = (detail?.results as unknown as StoreProduct | undefined) ?? null;
    const i = d?.insight ?? null;
    const reviewPoints = !!(i?.pros.length || i?.cons.length);
    const key = `${store}:${id}`;
    const picked: Picked = {
      id: key,
      name: card.title,
      image: card.image,
      detailHref: store === "amazon" ? `/find/${id}` : `/find/walmart/${id}?q=${encodeURIComponent(q)}`,
      specs: d?.specs.length ? Object.fromEntries(d.specs) : null,
      bought: card.bought,
      facts: {
        id: key,
        score: card.stars === null ? null : ruleScore(card.stars, card.reviews ?? 0),
        rating: card.stars,
        ratingCount: card.reviews ?? 0,
        ratingSource: store === "amazon" ? "amazon.com" : "walmart.com",
        platformReviews: 0,
        price: card.priceLabel,
        buyUrl: store === "amazon" ? withAffiliateTag(`https://www.amazon.com/dp/${id}`, tags) : card.url ?? null,
        store: store === "amazon" ? "Amazon" : "Walmart",
        good: (reviewPoints ? i!.pros : i?.details?.good ?? []).slice(0, 4),
        check: (reviewPoints ? i!.cons : i?.details?.check ?? []).slice(0, 3),
        fromDetails: !reviewPoints && !!i?.details,
      },
    };
    return picked;
  }));
  return rows.filter((r): r is Picked => r !== null);
}
