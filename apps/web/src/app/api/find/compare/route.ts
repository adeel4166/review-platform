import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { compareAdvice, pickWinner } from "@/server/compare-advice";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { loadPicked, parsePicks, type Picked } from "@/server/find/picked";

/** Compare products picked from store results, for the app (public). `?p=store|id|search words` (2 to 4 times); cache only, no store credits. */
export async function GET(req: Request) {
  return handle(async () => {
    const picks = parsePicks(new URL(req.url).searchParams.getAll("p"));
    const tags = await effectiveAffiliateTags(db).catch(() => new Map<string, string>());
    const items = await loadPicked(db, picks, tags).catch(() => [] as Picked[]);
    if (items.length < 2) return json({ items, winner: null, advice: null });
    const winner = pickWinner(items.map((i) => i.facts));
    const advice = await compareAdvice(db, items, { allow: () => limitStoreSearch(hashIp(ipOf(req))) }).catch(() => null);
    return json({ items, winner: winner ? { id: winner.id, score: winner.score } : null, advice });
  });
}