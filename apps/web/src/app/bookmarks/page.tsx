import Link from "next/link";
import { ArrowLeft, Bookmark, Film, Heart, MessageCircle } from "lucide-react";
import { cloudinaryDeliveryUrl } from "@rp/core";
import { db } from "@/server/db";
import { pageUser } from "@/server/page-auth";
import { t } from "@/i18n/en";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";
export const metadata = { title: `Saved · ${t("app.name")}` };

function resolveThumb(cloudName: string, key: string, isVideo: boolean) {
  if (!cloudName) return null;
  if (isVideo) return `https://res.cloudinary.com/${cloudName}/video/upload/c_fill,w_540,h_540,q_auto:good,f_jpg,so_1/${key.replace(/\.\w+$/, ".jpg")}`;
  return cloudinaryDeliveryUrl(cloudName, key);
}

/** ApexFans / Instagram-style Bookmarks & Saved Posts collection (role-guarded via pageUser). */
export default async function BookmarksPage() {
  const user = await pageUser("/bookmarks");
  const saved = await db.socialPostBookmark.findMany({
    where: { userId: user.id, post: { status: "PUBLISHED", author: { status: "ACTIVE" } } },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: {
      post: {
        select: {
          id: true,
          kind: true,
          caption: true,
          mediaKey: true,
          likesCount: true,
          commentsCount: true,
          author: { select: { handle: true, displayName: true } },
        },
      },
    },
  });

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";

  return (
    <main className="mx-auto max-w-[935px] px-4 py-6 md:px-6 md:py-10">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <Link href="/" className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            <span>Back to feed</span>
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-text">
            <Bookmark aria-hidden="true" className="h-5 w-5 text-primary" />
            <span>Saved posts</span>
          </h1>
          <p className="mt-1 text-sm text-text-muted">Only you can see what you&apos;ve bookmarked.</p>
        </div>
        <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold tabular-nums text-text-muted">
          {saved.length} saved
        </span>
      </div>

      {saved.length === 0 ? (
        <EmptyState
          level={2}
          title="No saved posts yet"
          description="Tap the bookmark icon on any photo or reel in your feed to save it here for later."
          action={
            <Link href="/" className="inline-flex min-h-target items-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">
              Explore feed
            </Link>
          }
        />
      ) : (
        <ul className="grid grid-cols-3 gap-1.5 sm:gap-4">
          {saved.map(({ post: p }) => {
            const isVideo = p.kind === "REEL";
            const thumb = resolveThumb(cloudName, p.mediaKey, isVideo);
            return (
              <li key={p.id}>
                <Link
                  href={`/p/${p.id}`}
                  className="group relative block aspect-square overflow-hidden rounded-md border border-border bg-bg-subtle sm:rounded-xl"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={p.caption || `@${p.author.handle}'s post`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-text-muted">
                      {p.caption || "Saved post"}
                    </div>
                  )}
                  {isVideo && (
                    <span className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-text backdrop-blur-xs">
                      <Film aria-hidden="true" className="h-3 w-3 text-primary" />
                      <span className="hidden sm:inline">Reel</span>
                    </span>
                  )}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg-inverse/55 px-2 text-on-primary opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none">
                    <div className="flex items-center gap-4 text-xs font-bold tabular-nums sm:text-sm">
                      <span className="inline-flex items-center gap-1">
                        <Heart aria-hidden="true" className="h-4 w-4 fill-current" />
                        {p.likesCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle aria-hidden="true" className="h-4 w-4 fill-current" />
                        {p.commentsCount}
                      </span>
                    </div>
                    <p className="truncate text-[11px] font-medium text-on-primary/90">@{p.author.handle}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
