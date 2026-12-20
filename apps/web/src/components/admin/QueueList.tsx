import { t } from "@/i18n/en";
import { formatScore, holdText, type QueueItem } from "@/lib/moderation-admin";
import { VerifiedBadge } from "../VerifiedBadge";

/** One card per waiting item. The title is the button, so the queue works with the keyboard without row clicks. */
export function QueueList({ items, selectedId, onOpen, now = Date.now() }: { items: QueueItem[]; selectedId?: string | null; onOpen: (id: string) => void; now?: number }) {
  if (items.length === 0) return <p>{t("mod.empty")}</p>;
  return (
    <ul aria-label={t("mod.queue.caption")} className="space-y-2">
      {items.map((c) => {
        const title = c.review ? c.review.title : t("mod.reply.item");
        const hold = holdText(c.holdExpiresAt, now);
        const text = c.review ? c.review.body : c.sellerReply?.body ?? "";
        const selected = selectedId === c.id;
        return (
          <li key={c.id} data-case-id={c.id} className={`relative rounded-lg border bg-surface p-3 text-sm ${selected ? "border-primary shadow-sm" : "border-border hover:border-primary"}`}>
            {/* after:inset-0 makes the whole card clickable with a single button. */}
            <button type="button" onClick={() => onOpen(c.id)} aria-pressed={selected} className="min-h-target text-left font-semibold text-text after:absolute after:inset-0">
              {title}<span className="sr-only"> — {t("mod.open")}</span>
            </button>
            <p className="line-clamp-2 break-words text-text-muted">{text}</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
              {c.review && <span className="text-star">{"★".repeat(c.review.rating)}<span className="sr-only"> {c.review.rating}/5</span></span>}
              {c.review && <span>{t("mod.item.by", { handle: c.review.author.handle })}</span>}
              <span>{c.createdAt.slice(0, 10)}</span>
              {c.aiScore !== null && <span>{t("mod.item.score", { score: formatScore(c.aiScore) })}</span>}
              {!!c.review?._count?.media && <span>{t("mod.item.media", { count: c.review._count.media })}</span>}
              {c.review?.verifiedBuyer && <VerifiedBadge />}
              {hold && <span data-testid="hold-expiry" className={hold.expired ? "font-semibold text-danger" : ""}><span aria-hidden="true">⏱ </span>{hold.expired ? t("mod.item.holdExpired") : t("mod.item.holdExpires", { left: hold.left })}</span>}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
