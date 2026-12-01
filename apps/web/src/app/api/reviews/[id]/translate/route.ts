import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { hashIp, ipOf, limitTranslate } from "@/server/ratelimit";
import { translateInput, translateReview } from "@/server/review-translate";
import { idParam } from "@/server/validation";
import type { Locale } from "@/i18n/config";

export const runtime = "nodejs";

/** Public: an AI translation of a published review into one of the site's languages (cached; new ones are rate-limited). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { locale } = translateInput.parse(await readJson(req));
    const ipHash = hashIp(ipOf(req));
    return json(await translateReview(db, idParam.parse((await ctx.params).id), locale as Locale, { charge: () => limitTranslate(ipHash) }));
  });
}
