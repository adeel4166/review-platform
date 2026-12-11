import Link from "next/link";
import { pageUser } from "@/server/page-auth";
import { notFound } from "next/navigation";
import { Film } from "lucide-react";
import { db } from "@/server/db";
import { mediaUrlFor } from "@/server/feed";
import { loadPostDetail } from "@/server/post-detail";
import { getT } from "@/i18n/server";
import { Avatar } from "@/components/ui/Avatar";
import { PostFollowButton } from "@/components/home/PostFollowButton";
import { SocialPostActions } from "@/components/home/SocialPostActions";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.post.title")} · ${t("app.name")}` };
}

/** Instagram-style single Photo Post / Video Reel detail view with real-time Like, Comment, Follow & Share. */
export default async function SocialPostPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  // Posts are for signed-in members only (soft wall: products and reviews stay public).
  const viewerId = (await pageUser(`/p/${id}`)).id;

  const detail = await loadPostDetail(db, id, viewerId);
  if (!detail) notFound();
  const { post, viewer } = detail;
  const viewerFollow = viewer.followId ? { id: viewer.followId } : null;
  const viewerLike = viewer.liked;
  const viewerBookmark = viewer.saved;

  const mediaUrl = mediaUrlFor(post.mediaKey) ?? "";
  const isVideo = post.kind === "REEL";
  const date = new Date(post.createdAt).toISOString().slice(0, 10);

  return (
    <main className="mx-auto max-w-[600px] px-4 py-6 md:px-6 md:py-10">

      <article className="overflow-hidden rounded-lg bg-surface shadow-sm">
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
                <Film aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                {t("pages.post.reel")}
              </span>
            )}
          </div>
        </header>

        <div className={`relative w-full overflow-hidden border-y border-border ${isVideo ? "bg-bg-inverse" : "bg-bg-subtle"}`}>
          {isVideo ? (
            <video src={mediaUrl} controls playsInline preload="metadata" className="mx-auto max-h-[75vh] w-full object-contain" />
          ) : (
            <img src={mediaUrl} alt={post.caption || t("pages.post.photoAlt", { name: post.author.displayName })} className="mx-auto max-h-[75vh] w-full object-contain" />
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
          isOwn={viewerId === post.authorId}
          defaultOpenComments
        />
      </article>
    </main>
  );
}
