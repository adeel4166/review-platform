import Link from "next/link";
import { MessageSquare, Star } from "lucide-react";
import { db } from "@/server/db";
import { INBOX_FILTERS, inboxQuery, listReplyTemplates, loadReviewInbox } from "@/server/seller-inbox";
import type { Actor } from "@/server/session";
import { Badge } from "@/components/ui/Badge";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/en";
import { DisputeButton, InboxReply, TemplateManager } from "./client";

/** Seller Hub "Reviews" view: filterable inbox, reply in place (templates, Pro AI draft), dispute to moderators. */
export async function SellerInbox({ actor, sellerId, sellerName, canManage, isPro, sp }: {
  actor: Actor; sellerId: string; sellerName: string; canManage: boolean; isPro: boolean;
  sp: { filter?: string; page?: string; productId?: string };
}) {
  const t = await getT();
  const q = inboxQuery.parse(sp);
  const [inbox, templates] = await Promise.all([loadReviewInbox(db, actor, sellerId, q), listReplyTemplates(db, actor, sellerId)]);
  const href = (f: string, page = 1) => `/seller/${sellerId}?view=reviews&filter=${f}${q.productId ? `&productId=${encodeURIComponent(q.productId)}` : ""}${page > 1 ? `&page=${page}` : ""}`;
  const pages = Math.max(1, Math.ceil(inbox.total / inbox.pageSize));

  return (
    <section className="space-y-4 rounded-lg bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text">{t("sg.inbox.title")}</h2>
          <p className="mt-0.5 text-xs text-text-muted">{t("sg.inbox.body", { unreplied: inbox.counts.unreplied, low: inbox.counts.low })}</p>
        </div>
        {isPro ? (
          <a href={`/api/sellers/${sellerId}/reviews/export`} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-text hover:bg-bg-subtle">{t("sg.inbox.export")}</a>
        ) : (
          <Link href={`/seller/${sellerId}/billing`} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-text-muted hover:bg-bg-subtle">{t("sg.inbox.export")} · Pro</Link>
        )}
      </div>

      <nav aria-label={t("sg.inbox.filters")} className="flex flex-wrap gap-2">
        {INBOX_FILTERS.map((f) => (
          <Link key={f} href={href(f)} aria-current={q.filter === f ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${q.filter === f ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted hover:text-text"}`}>
            {t(`sg.filter.${f}` as MessageKey)}
            {f === "unreplied" && inbox.counts.unreplied > 0 && <span className="ms-1 tabular-nums">({inbox.counts.unreplied})</span>}
          </Link>
        ))}
      </nav>

      <TemplateManager sellerId={sellerId} initial={templates} />

      {inbox.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-bg-subtle/40 px-6 py-10 text-center">
          <MessageSquare aria-hidden="true" className="mx-auto h-8 w-8 text-text-muted" strokeWidth={1.5} />
          <p className="mt-2 text-sm font-semibold text-text">{t("sg.inbox.empty")}</p>
          <Link href={`/seller/${sellerId}/requests`} className="mt-2 inline-block text-xs font-semibold text-link hover:underline">{t("sg.inbox.getMore")}</Link>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {inbox.items.map((r) => (
            <li key={r.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-bold tabular-nums ${r.rating <= 2 ? "bg-danger-bg text-danger" : "bg-bg-subtle text-text"}`}>
                    <Star aria-hidden="true" className="h-3 w-3 fill-current text-star" />{r.rating}.0
                  </span>
                  <span className="font-semibold text-text">@{r.author.handle}</span>
                  <span className="text-text-muted">{t("pages.sellerHub.on", { product: r.product.name })}</span>
                  {r.verified && <Badge variant="verified">{t("pages.sellerHub.verified")}</Badge>}
                  {r.invited && <Badge variant="neutral">{t("pages.embed.invited")}</Badge>}
                  {r.publishedAt && <time className="text-text-muted" dateTime={r.publishedAt}>{r.publishedAt.slice(0, 10)}</time>}
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/products/${r.product.slug}#rv-${r.id}`} className="text-xs font-semibold text-link hover:underline">{t("sg.inbox.open")}</Link>
                  {canManage && <DisputeButton sellerId={sellerId} reviewId={r.id} existing={r.dispute?.status ?? null} />}
                </div>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-text">{r.title}</h3>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-text-muted">{r.body}</p>
              <InboxReply sellerId={sellerId} reviewId={r.id} reviewer={r.author.displayName || r.author.handle} product={r.product.name}
                sellerName={sellerName} initial={r.reply ? { id: r.reply.id, status: r.reply.status as never, body: r.reply.body } : null} templates={templates} isPro={isPro} />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between text-xs" aria-label={t("sg.inbox.pages")}>
          {q.page > 1 ? <Link href={href(q.filter, q.page - 1)} className="font-semibold text-link">← {t("sg.prev")}</Link> : <span />}
          <span className="text-text-muted tabular-nums">{q.page} / {pages}</span>
          {q.page < pages ? <Link href={href(q.filter, q.page + 1)} className="font-semibold text-link">{t("sg.next")} →</Link> : <span />}
        </nav>
      )}
    </section>
  );
}
