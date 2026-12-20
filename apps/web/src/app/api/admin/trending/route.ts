import { z } from "zod";
import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { limitTrendingRefresh } from "@/server/ratelimit";
import { LIST_TYPES } from "@/server/trending/amazon-list";
import { listCategories, refreshInput, refreshPage, trendingList } from "@/server/trending/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const query = z.object({ category: z.string().min(1).max(64), list: z.enum(LIST_TYPES) });

/** Admin: the saved trending list of one category. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const q = query.parse(Object.fromEntries(new URL(req.url).searchParams));
    return json({ categories: await listCategories(db), ...(await trendingList(db, q.category, q.list)) });
  });
}

/** Admin: fetch one Amazon list page (the screen asks for page 1, then 2). Costs scraping credits, so it is rate limited. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    const input = refreshInput.parse(await readJson(req));
    await limitTrendingRefresh(actor.id);
    return json(await refreshPage(db, input));
  });
}
