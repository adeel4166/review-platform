"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Heart, MessageCircle, Send, Trash2 } from "lucide-react";
import { ReportDialog } from "@/components/ReportDialog";
import { useT } from "@/i18n/client";

interface CommentItem {
  id: string;
  body: string;
  createdAt: string;
  authorHandle: string;
  authorName: string;
  canDelete: boolean;
  canReport?: boolean;
}

/** Caption shape written by the composer for "bought elsewhere" reviews: "[4/5 · Store] Item — Title". */
const EXTERNAL_REVIEW = /^\[[1-5]\/5 · [^\]]+\] /;

/**
 * Full Instagram-style real-time action bar (Like, Comment, Share) + live comment drawer
 * for standalone Photo Posts & Video Reels.
 */
export function SocialPostActions({
  postId,
  caption,
  authorHandle,
  initialLikesCount,
  initialCommentsCount,
  initialLiked,
  initialSaved = false,
  signedIn,
  defaultOpenComments = false,
  isOwn = false,
}: {
  postId: string;
  caption: string;
  authorHandle: string;
  initialLikesCount: number;
  initialCommentsCount: number;
  initialLiked: boolean;
  initialSaved?: boolean;
  signedIn: boolean;
  defaultOpenComments?: boolean;
  /** The viewer wrote this post: no report button. */
  isOwn?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [liked, setLiked] = useState(initialLiked);
  const [likesCount, setLikesCount] = useState(initialLikesCount);
  const [commentsCount, setCommentsCount] = useState(initialCommentsCount);
  const [likeBusy, setLikeBusy] = useState(false);
  const [saved, setSaved] = useState(initialSaved);
  const [saveBusy, setSaveBusy] = useState(false);

  const [openComments, setOpenComments] = useState(defaultOpenComments);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadedComments, setLoadedComments] = useState(false);
  const [draft, setDraft] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch(`/api/posts/${postId}/comments`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        likesCount: number;
        commentsCount: number;
        liked: boolean;
        items: CommentItem[];
      };
      setLikesCount(data.likesCount);
      setCommentsCount(data.commentsCount);
      setLiked(data.liked);
      setComments(data.items);
      setLoadedComments(true);
    } catch {
      // ignore transient network errors during background sync
    }
  }, [postId]);

  useEffect(() => {
    if (!openComments) return;
    void fetchLive();
    const timer = setInterval(() => {
      void fetchLive();
    }, 8_000);
    return () => clearInterval(timer);
  }, [openComments, fetchLive]);

  async function onToggleLike() {
    if (!signedIn) {
      router.push(`/login?callbackUrl=/p/${postId}`);
      return;
    }
    if (likeBusy) return;
    setLikeBusy(true);
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikesCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    try {
      const res = await fetch(`/api/posts/${postId}/like`, { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as { liked: boolean; likesCount: number };
        setLiked(data.liked);
        setLikesCount(data.likesCount);
      } else {
        setLiked(!nextLiked);
        setLikesCount((c) => Math.max(0, c + (nextLiked ? -1 : 1)));
      }
    } catch {
      setLiked(!nextLiked);
      setLikesCount((c) => Math.max(0, c + (nextLiked ? -1 : 1)));
    } finally {
      setLikeBusy(false);
    }
  }

  async function onPostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) {
      router.push(`/login?callbackUrl=/p/${postId}`);
      return;
    }
    const text = draft.trim();
    if (!text || commentBusy) return;
    setCommentBusy(true);
    setCommentError(null);
    try {
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        comment?: CommentItem;
        commentsCount?: number;
        error?: { message?: string };
      };
      if (!res.ok || !data.comment) {
        setCommentError(data.error?.message ?? t("feed.comment.failed"));
        return;
      }
      setComments((prev) => [...prev, data.comment!]);
      if (typeof data.commentsCount === "number") setCommentsCount(data.commentsCount);
      setDraft("");
      setLoadedComments(true);
    } catch {
      setCommentError(t("feed.comment.network"));
    } finally {
      setCommentBusy(false);
    }
  }

  async function onDeleteComment(commentId: string) {
    const prev = comments;
    setComments((list) => list.filter((c) => c.id !== commentId));
    setCommentsCount((n) => Math.max(0, n - 1));
    try {
      const res = await fetch(`/api/posts/${postId}/comments/${commentId}`, { method: "DELETE" });
      if (res.ok) {
        const data = (await res.json()) as { commentsCount?: number };
        if (typeof data.commentsCount === "number") setCommentsCount(data.commentsCount);
      } else {
        setComments(prev);
      }
    } catch {
      setComments(prev);
    }
  }

  async function onToggleSave() {
    if (!signedIn) {
      router.push(`/login?callbackUrl=/p/${postId}`);
      return;
    }
    if (saveBusy) return;
    setSaveBusy(true);
    const next = !saved;
    setSaved(next);
    try {
      const res = await fetch(`/api/posts/${postId}/bookmark`, { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as { saved: boolean };
        setSaved(data.saved);
      } else {
        setSaved(!next);
      }
    } catch {
      setSaved(!next);
    } finally {
      setSaveBusy(false);
    }
  }

  async function onShare() {
    const url = `${window.location.origin}/p/${postId}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `@${authorHandle}`, text: caption || t("feed.post.by", { handle: authorHandle }), url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="apx-dashed-top mx-4 mb-4 mt-4 pt-3 sm:mx-6 sm:mb-5 sm:mt-5 sm:pt-4">
      {/* Instagram Action Row: Heart · Comment · Share */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleLike}
            disabled={likeBusy}
            aria-pressed={liked}
            aria-label={liked ? t("feed.post.unlike") : t("feed.post.like")}
            className="inline-flex min-h-target items-center gap-1.5 text-sm font-semibold text-text-muted transition-transform active:scale-95 motion-reduce:transition-none"
          >
            <Heart
              aria-hidden="true"
              className={`apx-like h-5 w-5 transition-colors ${liked ? "fill-current" : ""}`}
              strokeWidth={1.8}
            />
            <span className="tabular-nums">{likesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenComments((v) => !v)}
            aria-expanded={openComments}
            aria-label={t("feed.comments.toggle")}
            className="inline-flex min-h-target items-center gap-1.5 text-sm font-semibold text-text-muted transition-colors hover:text-link [&_svg]:text-primary-hover"
          >
            <MessageCircle aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
            <span className="tabular-nums">{commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={onShare}
            aria-label={t("feed.post.share")}
            className="inline-flex min-h-target items-center gap-1.5 text-sm font-semibold text-text-muted transition-colors hover:text-text [&_svg]:text-[var(--apx-share)]"
          >
            {copied ? (
              <>
                <Check aria-hidden="true" className="h-5 w-5 text-success" strokeWidth={2} />
                <span className="text-xs font-semibold text-success">{t("feed.copied")}</span>
              </>
            ) : (
              <Send aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
            )}
          </button>
        </div>

        <div className="flex items-center gap-1">
        {!isOwn && (
          <ReportDialog compact target="post" endpoint={`/api/posts/${encodeURIComponent(postId)}/reports`} reviewId={postId} reviewTitle={t("feed.post.reportTitle", { handle: authorHandle })} signedIn={signedIn} loginHref="/login" />
        )}
        <button
          type="button"
          onClick={onToggleSave}
          disabled={saveBusy}
          aria-pressed={saved}
          aria-label={saved ? t("feed.removeSaved") : t("feed.post.save")}
          className="inline-flex min-h-target items-center justify-center rounded-lg p-1 text-text transition-transform hover:text-text-muted active:scale-95 motion-reduce:transition-none"
        >
          <Bookmark aria-hidden="true" className={`h-5 w-5 ${saved ? "fill-current text-link" : ""}`} strokeWidth={1.8} />
        </button>
        </div>
      </div>

      {/* Experience posts ("bought elsewhere" reviews from the composer) are clearly told apart from checked product reviews. */}
      {EXTERNAL_REVIEW.test(caption) && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-bg-subtle px-2.5 py-0.5 text-xs font-semibold text-text-muted" title={t("feed.unverified.title")}>
          {t("feed.unverified")}
        </p>
      )}

      {/* Caption */}
      {caption && (
        <p className="mt-2 whitespace-pre-wrap break-words text-[0.925rem] leading-relaxed text-text-muted">
          <Link href={`/u/${authorHandle}`} className="me-1.5 font-semibold hover:underline">
            @{authorHandle}
          </Link>
          {caption}
        </p>
      )}

      {/* Toggle link if comments exist and drawer is closed */}
      {!openComments && commentsCount > 0 && (
        <button
          type="button"
          onClick={() => setOpenComments(true)}
          className="mt-1.5 text-xs font-medium text-text-muted hover:text-text"
        >
          {commentsCount === 1 ? t("feed.comments.viewAllOne", { count: commentsCount }) : t("feed.comments.viewAll", { count: commentsCount })}
        </button>
      )}

      {/* Live Instagram-style Comment Thread + Composer */}
      {openComments && (
        <div className="mt-4 space-y-3 border-t border-dashed border-border pt-4">
          {!loadedComments ? (
            <p className="text-xs text-text-muted">{t("feed.comments.loading")}</p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-text-muted">{t("feed.comments.empty")}</p>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto pe-1">
              {comments.map((c) => (
                <li key={c.id} className="group flex items-start justify-between gap-2 text-sm">
                  <p className="min-w-0 break-words leading-snug text-text">
                    <Link href={`/u/${c.authorHandle}`} className="me-1.5 font-semibold hover:underline">
                      @{c.authorHandle}
                    </Link>
                    <span>{c.body}</span>
                  </p>
                  <span className="flex shrink-0 items-center">
                  {c.canReport && (
                    <ReportDialog compact target="comment" endpoint={`/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c.id)}/reports`} reviewId={c.id} reviewTitle={t("feed.comment.reportTitle", { handle: c.authorHandle })} signedIn={signedIn} loginHref="/login" />
                  )}
                  {c.canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteComment(c.id)}
                      aria-label={t("feed.comment.delete")}
                      className="shrink-0 p-1 text-text-muted opacity-60 transition-opacity hover:text-danger group-hover:opacity-100"
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {commentError && <p role="alert" className="text-xs text-danger">{commentError}</p>}

          <form onSubmit={onPostComment} className="flex items-center gap-2 pt-1">
            <label htmlFor={`comment-${postId}`} className="sr-only">{t("feed.comment.add")}</label>
            <input
              id={`comment-${postId}`}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={signedIn ? t("feed.comment.placeholder") : t("feed.comment.signIn")}
              maxLength={1000}
              className="min-w-0 flex-1 rounded-full border border-border bg-bg-subtle px-3.5 py-2 text-sm text-text placeholder:text-text-muted focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus"
            />
            <button
              type="submit"
              disabled={commentBusy || !draft.trim()}
              className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-link transition-colors hover:bg-primary-subtle disabled:opacity-40"
            >
              {commentBusy ? "…" : t("feed.comment.post")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
