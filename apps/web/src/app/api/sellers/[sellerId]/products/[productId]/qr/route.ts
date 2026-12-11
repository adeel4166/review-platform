import { db } from "@/server/db";
import { handle } from "@/server/http";
import { productReviewQr } from "@/server/seller-requests";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Members only: SVG QR code of the product's review page (`?download=1` saves it as a file). */
export async function GET(req: Request, ctx: { params: Promise<{ sellerId: string; productId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const p = await ctx.params;
    const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/+$/, "");
    const qr = await productReviewQr(db, actor, idParam.parse(p.sellerId), idParam.parse(p.productId), base);
    const download = new URL(req.url).searchParams.get("download") === "1";
    return new Response(qr.svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
        ...(download ? { "Content-Disposition": `attachment; filename="review-qr-${qr.slug}.svg"` } : {}),
      },
    });
  });
}
