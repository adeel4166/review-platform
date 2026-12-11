import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { loadSellerProfile, sellerProfileInput, updateSellerProfile } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    return json(await loadSellerProfile(db, actor, idParam.parse((await ctx.params).sellerId)));
  });
}

/** Owner/manager: public business details (about text, website, contact email/phone, WhatsApp). Empty string clears a field. */
export async function PATCH(req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const body = await readJson(req);
    const actor = await requireUser();
    return json(await updateSellerProfile(db, actor, idParam.parse((await ctx.params).sellerId), sellerProfileInput.parse(body)));
  });
}
