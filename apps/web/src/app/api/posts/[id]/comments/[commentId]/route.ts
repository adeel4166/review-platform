import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** Delete a comment (allowed for comment author, post owner, or staff). */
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

    const allowed = actor.id === comment.authorId || actor.id === comment.post.authorId || actor.role !== "user";
    if (!allowed) throw new HttpError(403, "forbidden", "You cannot delete this comment");

    const commentsCount = await db.$transaction(async (tx) => {
      await tx.socialPostComment.delete({ where: { id: commentId } });
      const count = await tx.socialPostComment.count({ where: { postId: id } });
      await tx.socialPost.update({ where: { id }, data: { commentsCount: count } });
      return count;
    });

    return json({ deleted: true, commentsCount }, 200);
  });
}
