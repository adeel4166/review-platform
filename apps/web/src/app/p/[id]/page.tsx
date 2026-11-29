import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Film } from "lucide-react";
import { cloudinaryDeliveryUrl } from "@rp/core";
import { db } from "@/server/db";
import { optionalUserId } from "@/server/viewer";
import { t } from "@/i18n/en";
import { Avatar } from "@/components/ui/Avatar";
import { PostFollowButton } from "@/components/home/PostFollowButton";
import { SocialPostActions } from "@/components/home/SocialPostActions";

export const dynamic = "force-dynamic";
export const metadata = { title: `Post · ${t("app.name")}` };

/** Instagram-style single Photo Post / Video Reel detail view with real-time Like, Comment, Follow & Share. */
export default async function SocialPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewerId = await optionalUserId();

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
  if (!post) notFound();

  const [viewerLike, viewerBookmark, viewerFollow] = viewerId
    ? await Promise.all([
        db.socialPostLike.findUnique({ where: { postId_userId: { postId: post.id, userId: viewerId } }, select: { postId: true } }),
        db.socialPostBookmark.findUnique({ where: { postId_userId: { postId: post.id, userId: viewerId } }, select: { postId: true } }),
        viewerId !== post.authorId
          ? db.follow.findFirst({ where: { followerId: viewerId, targetType: "USER", followedUserId: post.authorId }, select: { id: true } })
          : Promise.resolve(null),
      ])
    : [null, null, null];

  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  const mediaUrl = cloud
    ? cloudinaryDeliveryUrl(cloud, post.mediaKey)
    : `${(process.env.MEDIA_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "")}/${post.mediaKey}`;
  const isVideo = post.kind === "REEL";
  const date = new Date(post.createdAt).toISOString().slice(0, 10);

  return (
    <main className="mx-auto max-w-[600px] px-4 py-6 md:px-6 md:py-10">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href={`/u/${post.author.handle}${isVideo ? "?tab=reels" : ""}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          <span>@{post.author.handle}</span>
        </Link>
      </div>

      <article className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
        <header className="flex items-center justify-between gap-3 px-4 py-3">
          <Link href={`/u/${post.author.handle}`} className="flex min-w-0 items-center gap-3">
            <Avatar name={post.author.displayName} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-text">@{post.author.handle}</p>
              <p className="truncate text-xs text-text-muted">{post.author.displayName} · {date}</p>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            {viewerId !== post.authorId && (
              <PostFollowButton
                authorId={post.authorId}
                initialFollowId={viewerFollow?.id ?? null}
                signedIn={!!viewerId}
              />
            )}
            {isVideo && (
              <span className="inline-flex items-center gap-1 rounded-full bg-bg-subtle px-2.5 py-1 text-xs font-semibold text-text">
                <Film aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                Reel
              </span>
            )}
          </div>
        </header>

        <div className={`relative w-full overflow-hidden border-y border-border ${isVideo ? "bg-bg-inverse" : "bg-bg-subtle"}`}>
          {isVideo ? (
            <video src={mediaUrl} controls playsInline preload="metadata" className="mx-auto max-h-[75vh] w-full object-contain" />
          ) : (
            <img src={mediaUrl} alt={post.caption || `${post.author.displayName}'s photo`} className="mx-auto max-h-[75vh] w-full object-contain" />
          )}
        </div>

        <SocialPostActions
          postId={post.id}
          caption={post.caption}
          authorHandle={post.author.handle}
          initialLikesCount={post.likesCount}
          initialCommentsCount={post.commentsCount}
          initialLiked={!!viewerLike}
          initialSaved={!!viewerBookmark}
          signedIn={!!viewerId}
          defaultOpenComments
        />
      </article>
    </main>
  );
}
