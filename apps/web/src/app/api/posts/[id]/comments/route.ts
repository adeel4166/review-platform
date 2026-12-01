import { z } from "zod";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { isBlockedEitherWay, notifyUser } from "@/server/notifications";
import { limitComment } from "@/server/ratelimit";
import { assertAllowedText } from "@/server/content-rules";
import { requireUser } from "@/server/session";
import { optionalUserId } from "@/server/viewer";

export const runtime = "nodejs";

const commentInput = z.object({
  body: z.string().trim().min(1, "Write a comment first").max(1000, "Comment is too long"),
});

/** List latest comments + live like/comment counts for a SocialPost. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const viewerId = await optionalUserId();

    const post = await db.socialPost.findFirst({
      where: { id, status: "PUBLISHED", author: { status: "ACTIVE" } },
      select: { id: true, authorId: true, likesCount: true, commentsCount: true },
    });
    if (!post) throw new HttpError(404, "not_found", "Post not found");

    // Comments by people the viewer blocked (or who blocked the viewer) are left out of the viewer's thread.
    const blockedIds = viewerId
      ? (await db.userBlock.findMany({ where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] }, select: { blockerId: true, blockedId: true }, take: 500 }))
          .map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId))
      : [];
    const [comments, viewerLike] = await Promise.all([
      db.socialPostComment.findMany({
        where: { postId: id, status: "PUBLISHED", author: { status: "ACTIVE" }, ...(blockedIds.length ? { authorId: { notIn: blockedIds } } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 100,
        select: {
          id: true,
          body: true,
          createdAt: true,
          authorId: true,
          author: { select: { handle: true, displayName: true } },
        },
      }),
      viewerId
        ? db.socialPostLike.findUnique({ where: { postId_userId: { postId: id, userId: viewerId } }, select: { postId: true } })
        : Promise.resolve(null),
    ]);

    return json({
      likesCount: post.likesCount,
      commentsCount: post.commentsCount,
      liked: !!viewerLike,
      items: comments.map((c) => ({
        id: c.id,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
        authorHandle: c.author.handle,
        authorName: c.author.displayName,
        canDelete: !!viewerId && (viewerId === c.authorId || viewerId === post.authorId),
        canReport: !!viewerId && viewerId !== c.authorId,
      })),
    });
  });
}

/** Add a new comment to a SocialPost and update commentsCount atomically. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const { id } = await params;
    const input = commentInput.parse(await readJson(req));

    const post = await db.socialPost.findFirst({
      where: { id, status: "PUBLISHED", author: { status: "ACTIVE" } },
      select: { id: true, authorId: true, kind: true },
    });
    if (!post) throw new HttpError(404, "not_found", "Post not found");
    if (await isBlockedEitherWay(db, actor.id, post.authorId)) throw new HttpError(403, "blocked", "You can't comment on this post.");
    await limitComment(actor.id);
    assertAllowedText(input.body);

    const result = await db.$transaction(async (tx) => {
      const c = await tx.socialPostComment.create({
        data: { postId: id, authorId: actor.id, body: input.body },
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: { handle: true, displayName: true } },
        },
      });
      const commentsCount = await tx.socialPostComment.count({ where: { postId: id, status: "PUBLISHED" } });
      await tx.socialPost.update({ where: { id }, data: { commentsCount } });
      return {
        comment: {
          id: c.id,
          body: c.body,
          createdAt: c.createdAt.toISOString(),
          authorHandle: c.author.handle,
          authorName: c.author.displayName,
          canDelete: true,
        },
        commentsCount,
      };
    });

    if (post.authorId !== actor.id) {
      await notifyUser(db, {
        recipientId: post.authorId,
        actorId: actor.id,
        type: "POST_COMMENTED",
        entityType: "SocialPost",
        entityId: post.id,
        groupKey: `comment:${result.comment.id}`,
        data: {
          actorHandle: result.comment.authorHandle,
          actorName: result.comment.authorName,
          kind: post.kind,
          preview: input.body.slice(0, 100),
        },
      }).catch(() => undefined);
    }

    return json(result, 201);
  });
}
