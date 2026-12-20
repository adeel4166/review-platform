import Link from "next/link";
import { ApproveButton, LiftButton, RemoveButton } from "./Moderate";
import { Pill, fmtDate, fmtDateTime } from "./ui";

/** Server-safe lists shared by the admin user, seller and enforcement pages. */

const LIVE = ["PENDING", "PUBLISHED", "HIDDEN"];
const Empty = ({ what }: { what: string }) => <p className="py-4 text-center text-sm text-text-muted">No {what} yet.</p>;
const Actions = ({ children }: { children: React.ReactNode }) => <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>;

export interface ReviewRow {
  id: string; rating: number; title: string; body: string; status: string; createdAt: Date;
  author: { id: string; displayName: string; handle: string }; product: { name: string; slug: string };
}
export function ReviewList({ items, showAuthor }: { items: ReviewRow[]; showAuthor?: boolean }) {
  if (!items.length) return <Empty what="reviews" />;
  return (
    <ul className="divide-y divide-border">
      {items.map((r) => (
        <li key={r.id} className="py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-bold text-warning" aria-label={`${r.rating} of 5 stars`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
            <span className="font-semibold">{r.title}</span>
            <Pill>{r.status}</Pill>
          </div>
          <p className="mt-1 line-clamp-3 text-sm text-text">{r.body}</p>
          <p className="mt-1 text-xs text-text-muted">
            on <Link href={`/products/${r.product.slug}`} className="text-link">{r.product.name}</Link>
            {showAuthor && <> · by <Link href={`/admin/users/${r.author.id}`} className="text-link">{r.author.displayName}</Link></>} · {fmtDate(r.createdAt)}
          </p>
          {LIVE.includes(r.status) && <Actions><RemoveButton kind="review" id={r.id} /></Actions>}
        </li>
      ))}
    </ul>
  );
}

export function PostList({ items }: { items: { id: string; kind: string; caption: string; mediaUrl: string | null; status: string; createdAt: Date; likesCount: number; commentsCount: number }[] }) {
  if (!items.length) return <Empty what="posts" />;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((p) => (
        <li key={p.id} className="flex flex-col rounded-md border border-border p-3">
          {p.mediaUrl && (p.kind === "REEL"
            ? <video src={p.mediaUrl} controls preload="metadata" className="h-48 w-full rounded-md bg-bg-subtle object-contain" />
            : <img src={p.mediaUrl} alt="" loading="lazy" className="h-48 w-full rounded-md bg-bg-subtle object-contain" />)}
          <p className="mt-2 line-clamp-3 text-sm">{p.caption || <span className="text-text-muted">No caption</span>}</p>
          <p className="mt-1 text-xs text-text-muted">{p.kind === "REEL" ? "Reel" : "Photo"} · {fmtDate(p.createdAt)} · {p.likesCount} likes · {p.commentsCount} comments</p>
          <div className="mt-2"><Pill>{p.status}</Pill></div>
          {LIVE.includes(p.status) && (
            <Actions>
              {p.status !== "PUBLISHED" && <ApproveButton id={p.id} />}
              <RemoveButton kind="post" id={p.id} />
            </Actions>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Comments and business replies: one line of text, its state and Delete. */
export function TextList({ kind, items }: { kind: "comment" | "reply"; items: { id: string; body: string; status: string; createdAt: Date }[] }) {
  if (!items.length) return <Empty what={kind === "comment" ? "comments" : "replies"} />;
  return (
    <ul className="divide-y divide-border">
      {items.map((c) => (
        <li key={c.id} className="py-3">
          <p className="text-sm">{c.body}</p>
          <p className="mt-1 flex items-center gap-2 text-xs text-text-muted">{fmtDate(c.createdAt)} <Pill>{c.status}</Pill></p>
          {(kind === "comment" ? c.status === "PUBLISHED" || c.status === "HIDDEN" : c.status === "PUBLISHED") && <Actions><RemoveButton kind={kind} id={c.id} /></Actions>}
        </li>
      ))}
    </ul>
  );
}

export const PENALTY: Record<string, string> = {
  WARNING: "Warning", CONTENT_REMOVAL: "Content deleted", POSTING_RESTRICTION: "Posting blocked", VOTING_RESTRICTION: "Voting blocked",
  VERIFIED_LABEL_REVOKED: "Verified label removed", SUSPENSION: "Account suspended", BAN: "Account banned",
  SELLER_REPLY_RESTRICTION: "Cannot reply to reviews", SELLER_SUSPENSION: "Business suspended",
};

export interface PenaltyRow {
  id: string; type: string; status: string; reasonCode: string; publicReason: string; startsAt: Date; endsAt: Date | null;
  subjectUser?: { id: string; displayName: string; handle: string } | null;
  subjectSeller?: { id: string; name: string } | null;
}

/** Where a running penalty can be ended early; other kinds are final (an appeal overturns them). */
function liftPath(a: PenaltyRow, sellerId?: string, userId?: string) {
  const seller = a.subjectSeller?.id ?? sellerId;
  const user = a.subjectUser?.id ?? userId;
  if (a.type === "SELLER_SUSPENSION" && seller) return `/api/admin/sellers/${seller}/unsuspend`;
  if (a.type !== "SELLER_REPLY_RESTRICTION") return null;
  if (seller) return `/api/admin/sellers/${seller}/reply-restriction/${a.id}/lift`;
  return user ? `/api/admin/users/${user}/reply-restriction/${a.id}/lift` : null;
}

export function PenaltyList({ items, sellerId, userId }: { items: PenaltyRow[]; sellerId?: string; userId?: string }) {
  if (!items.length) return <Empty what="penalties" />;
  return (
    <ul className="divide-y divide-border">
      {items.map((a) => {
        const path = a.status === "ACTIVE" ? liftPath(a, sellerId, userId) : null;
        return (
          <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {PENALTY[a.type] ?? a.type}
                <Pill tone={a.status === "ACTIVE" ? "SUSPENDED" : "x"}>{a.status === "ACTIVE" ? "running" : a.status.toLowerCase()}</Pill>
              </p>
              {a.subjectSeller ? <p className="text-sm">Business: <Link href={`/admin/sellers/${a.subjectSeller.id}`} className="text-link">{a.subjectSeller.name}</Link></p>
                : a.subjectUser ? <p className="text-sm">User: <Link href={`/admin/users/${a.subjectUser.id}`} className="text-link">{a.subjectUser.displayName}</Link> <span className="text-text-muted">@{a.subjectUser.handle}</span></p> : null}
              <p className="mt-1 text-sm text-text-muted">{a.publicReason}</p>
              <p className="mt-1 text-xs text-text-muted">From {fmtDateTime(a.startsAt)}{a.endsAt ? ` until ${fmtDate(a.endsAt)}` : ""}</p>
            </div>
            {path && <LiftButton path={path} />}
          </li>
        );
      })}
    </ul>
  );
}
