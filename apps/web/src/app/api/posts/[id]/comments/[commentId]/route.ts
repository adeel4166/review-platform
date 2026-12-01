import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireTwoFactor, requireUser } from "@/server/session";

const STAFF_ROLES: ReadonlySet<string> = new Set(["moderator", "senior_moderator", "admin", "super_admin"]);

export const runtime = "nodejs";

/** Delete a comment: its author, the post owner, or moderation staff with a verified second factor (staff removals are audited). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; commentId: string }> },
) {
  return handle(async () => {
    const actor = await requireUser();
    const { id, commentId } = await params;

    const comment = await db.socialPostComment.findFirst({
      where: { id: commentId, postId: id },
      select: { id: true, authorId: true, post: { select: { authorId: true } } },
    });
    if (!comment) throw new HttpError(404, "not_found", "Comment not found");

    const isParticipant = actor.id === comment.authorId || actor.id === comment.post.authorId;
    if (!isParticipant) {
      if (!STAFF_ROLES.has(actor.role)) throw new HttpError(403, "forbidden", "You cannot delete this comment");
      requireTwoFactor(actor);
    }
    const asStaff = !isParticipant;

    const commentsCount = await db.$transaction(async (tx) => {
      await tx.socialPostComment.delete({ where: { id: commentId } });
      const count = await tx.socialPostComment.count({ where: { postId: id, status: "PUBLISHED" } });
      await tx.socialPost.update({ where: { id }, data: { commentsCount: count } });
      if (asStaff) {
        await tx.auditLog.create({ data: { actorType: "STAFF", actorId: actor.id, action: "comment.remove", entityType: "SocialPostComment", entityId: commentId, metadata: { postId: id } } });
      }
      return count;
    });

    return json({ deleted: true, commentsCount }, 200);
  });
}
