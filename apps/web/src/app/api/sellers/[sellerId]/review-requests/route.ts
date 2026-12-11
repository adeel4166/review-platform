import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { createReviewRequests, listReviewRequests, reviewRequestInput } from "@/server/seller-requests";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Review requests of the business (masked emails) with 30-day stats and the plan allowance. Members only. */
export async function GET(req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const page = Math.max(1, Math.min(500, Number(new URL(req.url).searchParams.get("page")) || 1));
    return json(await listReviewRequests(db, actor, idParam.parse((await ctx.params).sellerId), page));
  });
}

/** Owner/manager: email requests (one invite link each, mailed by the worker, one reminder) or shareable links (WhatsApp/SMS). */
export async function POST(req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const body = await readJson(req);
    const actor = await requireUser();
    const sellerId = idParam.parse((await ctx.params).sellerId);
    const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/+$/, "");
    return json(await createReviewRequests(db, actor, sellerId, reviewRequestInput.parse(body), base), 201);
  });
}
