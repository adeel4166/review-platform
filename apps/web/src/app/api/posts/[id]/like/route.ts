import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { isBlockedEitherWay, notifyUser } from "@/server/notifications";
import { limitReaction } from "@/server/ratelimit";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** Toggle like/unlike on a standalone SocialPost atomically in MySQL + notify post author on like. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const { id } = await params;

    const post = await db.socialPost.findFirst({
      where: { id, status: "PUBLISHED", author: { status: "ACTIVE" } },
      select: { id: true, authorId: true, kind: true, caption: true },
    });
    if (!post) throw new HttpError(404, "not_found", "Post not found");
    if (await isBlockedEitherWay(db, actor.id, post.authorId)) throw new HttpError(403, "blocked", "You can't interact with this post.");
    await limitReaction(actor.id);

    const result = await db.$transaction(async (tx) => {
      const existing = await tx.socialPostLike.findUnique({
        where: { postId_userId: { postId: id, userId: actor.id } },
        select: { postId: true },
      });
      if (existing) {
        await tx.socialPostLike.delete({ where: { postId_userId: { postId: id, userId: actor.id } } });
      } else {
        await tx.socialPostLike.create({ data: { postId: id, userId: actor.id } });
      }
      const likesCount = await tx.socialPostLike.count({ where: { postId: id } });
      await tx.socialPost.update({ where: { id }, data: { likesCount } });
      return { liked: !existing, likesCount };
    });

    if (result.liked && post.authorId !== actor.id) {
      const actorRow = await db.user.findUnique({ where: { id: actor.id }, select: { handle: true, displayName: true } });
      if (actorRow) {
        await notifyUser(db, {
          recipientId: post.authorId,
          actorId: actor.id,
          type: "POST_LIKED",
          entityType: "SocialPost",
          entityId: post.id,
          groupKey: `like:${post.id}:${actor.id}`,
          data: {
            actorHandle: actorRow.handle,
            actorName: actorRow.displayName,
            kind: post.kind,
            preview: post.caption.slice(0, 80),
          },
        }).catch(() => undefined);
      }
    }

    return json(result, 200);
  });
}
