import { z } from "zod";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireUser } from "@/server/session";
import { paddleConfig } from "@/server/billing/paddle";
import { startCheckout } from "@/server/billing/service";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

const Body = z.object({ planType: z.enum(["MONTHLY", "YEARLY"]) });

/** Business owner: prepare a Paddle overlay checkout (client token, price id, our reference). Paddle.js opens it in the browser. */
export async function POST(req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const sellerId = idParam.parse((await params).sellerId);
    const { planType } = Body.parse(await readJson(req));
    const cfg = paddleConfig();
    if (!cfg) throw new HttpError(503, "billing_unavailable", "Online payment is not available yet. Please try again later.");
    return json(await startCheckout(db, actor, sellerId, cfg, planType));
  });
}
