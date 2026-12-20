import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { affiliateOverview, affiliateTagDelete, affiliateTagInput, deleteAffiliateTag, setAffiliateTag } from "@/server/admin/affiliate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: every Amazon storefront with its tag (admin, Product import or env) and which one wins. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json({ storefronts: await affiliateOverview(db) });
  });
}

/** Admin: add or change the Associates tag of one storefront. Applied to every Amazon buy link at click time. Audited. */
export async function PUT(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await setAffiliateTag(db, actor, affiliateTagInput.parse(await readJson(req))));
  });
}

/** Admin: remove the admin tag of one storefront. Audited. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await deleteAffiliateTag(db, actor, affiliateTagDelete.parse(await readJson(req))));
  });
}
