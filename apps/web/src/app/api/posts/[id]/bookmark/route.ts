import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireUser } from "@/server/session";
import { limitReaction } from "@/server/ratelimit";

export const runtime = "nodejs";

/** Toggle bookmark/save on a SocialPost atomically in MySQL. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    await limitReaction(actor.id);
    const { id } = await params;

    const post = await db.socialPost.findFirst({
      where: { id, status: "PUBLISHED", author: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!post) throw new HttpError(404, "not_found", "Post not found");

    const existing = await db.socialPostBookmark.findUnique({
      where: { postId_userId: { postId: id, userId: actor.id } },
      select: { postId: true },
    });
    if (existing) {
      await db.socialPostBookmark.delete({ where: { postId_userId: { postId: id, userId: actor.id } } });
      return json({ saved: false }, 200);
    }
    await db.socialPostBookmark.create({ data: { postId: id, userId: actor.id } });
    return json({ saved: true }, 200);
  });
}
