import type { Db } from "./db";
import { mediaUrlFor } from "./feed";

/** One published photo post / reel with the viewer's state (web `/p/[id]` and `GET /api/posts/[id]`). Null when missing or hidden. */
export async function loadPostDetail(db: Db, id: string, viewerId: string | null) {
  const post = await db.socialPost.findFirst({
    where: { id, status: "PUBLISHED", author: { status: "ACTIVE" } },
    select: {
      id: true,
      authorId: true,
      kind: true,
      caption: true,
      mediaKey: true,
      likesCount: true,
      commentsCount: true,
      createdAt: true,
      author: { select: { handle: true, displayName: true, trustBand: true } },
    },
  });
  if (!post) return null;

  const [like, bookmark, follow] = viewerId
    ? await Promise.all([
        db.socialPostLike.findUnique({ where: { postId_userId: { postId: post.id, userId: viewerId } }, select: { postId: true } }),
        db.socialPostBookmark.findUnique({ where: { postId_userId: { postId: post.id, userId: viewerId } }, select: { postId: true } }),
        viewerId !== post.authorId
          ? db.follow.findFirst({ where: { followerId: viewerId, targetType: "USER", followedUserId: post.authorId }, select: { id: true } })
          : Promise.resolve(null),
      ])
    : [null, null, null];

  return { post, viewer: { liked: !!like, saved: !!bookmark, followId: follow?.id ?? null, isOwn: viewerId === post.authorId } };
}

type PostDetail = NonNullable<Awaited<ReturnType<typeof loadPostDetail>>>;

/** JSON shape for API clients; same fields as a feed `POST` item so the app can share one model. */
export function postDetailToJson({ post, viewer }: PostDetail) {
  return {
    post: {
      id: post.id,
      kind: post.kind,
      caption: post.caption,
      mediaUrl: mediaUrlFor(post.mediaKey),
      likesCount: post.likesCount,
      commentsCount: post.commentsCount,
      createdAt: post.createdAt.toISOString(),
      author: { id: post.authorId, ...post.author },
      viewer,
    },
  };
}
