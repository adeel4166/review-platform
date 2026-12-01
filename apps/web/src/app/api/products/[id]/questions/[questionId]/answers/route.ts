import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { answerInput, answerQuestion } from "@/server/product-qa";
import { limitComment } from "@/server/ratelimit";
import { requireVerifiedUser } from "@/server/verified-user";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Answer a question (verified email). Members of the selling business are labelled "From the business". */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  return handle(async () => {
    const actor = await requireVerifiedUser();
    await limitComment(actor.id);
    const input = answerInput.parse(await readJson(req));
    const { id, questionId } = await ctx.params;
    return json(await answerQuestion(db, actor.id, idParam.parse(id), idParam.parse(questionId), input), 201);
  });
}
