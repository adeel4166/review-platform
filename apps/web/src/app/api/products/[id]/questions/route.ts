import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { askQuestion, listQuestions, questionInput } from "@/server/product-qa";
import { limitComment } from "@/server/ratelimit";
import { requireVerifiedUser } from "@/server/verified-user";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Public: a product's published questions with their published answers (business answers first). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => json(await listQuestions(db, idParam.parse((await ctx.params).id))));
}

/** Ask a question (verified email). New/low-trust accounts wait for a moderator; the business is notified once it is live. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireVerifiedUser();
    await limitComment(actor.id);
    const input = questionInput.parse(await readJson(req));
    return json(await askQuestion(db, actor.id, idParam.parse((await ctx.params).id), input), 201);
  });
}
