import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { sellerWarningInput, setSellerWarning } from "@/server/admin/sellers";
import { requireAdmin, requireStepUp } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Set (`{text}`) or clear (`{text:null}`) the public consumer warning on a business. Step-up required. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    const id = idParam.parse((await ctx.params).id);
    return json(await setSellerWarning(db, actor, id, sellerWarningInput.parse(await readJson(req))));
  });
}
