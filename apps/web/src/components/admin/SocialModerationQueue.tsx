"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, Film, Inbox, RefreshCw, X } from "lucide-react";
import { ApiError, api } from "@/lib/upload";
import { QueueError, QueueLoading } from "./QueueStates";

interface ReportRow { reason: string; details: string | null; weight: number; createdAt: string }
interface PostRow {
  id: string; kind: "PHOTO" | "REEL"; caption: string; mediaUrl: string | null; createdAt: string; status: string;
  author: { handle: string; trustBand: string; createdAt: string };
  reports?: ReportRow[];
}
interface CommentRow { id: string; postId: string; body: string; createdAt: string; status: string; author: { handle: string }; reports: ReportRow[] }
interface NoticeRow { id: string; targetUrl: string | null; reason: string; details: string | null; createdAt: string; canReply: boolean }
interface QaRow {
  kind: "QUESTION" | "ANSWER"; id: string; body: string; createdAt: string; status: string; asSeller: boolean; context: string | null;
  author: { handle: string; trustBand: string }; product: { slug: string; name: string }; reports: ReportRow[];
}
interface Queue { pending: PostRow[]; reportedPosts: PostRow[]; reportedComments: CommentRow[]; notices: NoticeRow[]; qa: QaRow[] }
type Kind = "POST" | "COMMENT" | "NOTICE" | "QUESTION" | "ANSWER";

const ERROR_TEXT: Record<string, string> = {
  CONFLICT_OF_INTEREST: "This is your own content, so another moderator has to decide it.",
  invalid_transition: "Another moderator already decided this.",
  not_found: "This was already decided or deleted.",
  TWO_FACTOR_REQUIRED: "Verify your second factor to make decisions.",
};
const day = (iso: string) => new Date(iso).toISOString().slice(0, 10);
const reasonLabel = (r: string) => r.replaceAll("_", " ").toLowerCase();
const inputCls = "mt-1.5 block h-10 w-full rounded-md border border-transparent bg-bg px-3.5 text-sm text-text placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary";
const btn = "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-60";

function Reports({ rows }: { rows: ReportRow[] }) {
  if (!rows.length) return null;
  return (
    <ul className="mt-2 space-y-1 rounded-md bg-bg-subtle px-3 py-2 text-xs text-text-muted">
      {rows.map((r, i) => (
        <li key={i}><span className="font-semibold text-text">{reasonLabel(r.reason)}</span>{r.weight === 0 ? " (new account)" : ""} · {day(r.createdAt)}{r.details ? ` — ${r.details}` : ""}</li>
      ))}
    </ul>
  );
}

interface ActionsProps {
  kind: Kind; id: string; keepLabel: string; removeLabel: string;
  busy: boolean; removing: boolean; reason: string;
  onReason: (v: string) => void; onStartRemove: () => void; onCancel: () => void; onDecide: (d: "KEEP" | "REMOVE") => void;
}

function Actions({ kind, id, keepLabel, removeLabel, busy, removing, reason, onReason, onStartRemove, onCancel, onDecide }: ActionsProps) {
  if (removing) {
    return (
      <div className="mt-4 border-t border-border pt-4">
        <label htmlFor={`sm-reason-${id}`} className="block text-xs font-semibold text-text-muted">{kind === "NOTICE" ? "What was done (internal note)" : "Reason the author will see"}</label>
        <input id={`sm-reason-${id}`} value={reason} maxLength={500} onChange={(e) => onReason(e.target.value)} placeholder={kind === "NOTICE" ? "e.g. Removed the linked review" : "e.g. Shows another person's phone number"} className={inputCls} />
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={busy} onClick={() => onDecide("REMOVE")} className={`${btn} bg-danger text-white hover:opacity-90`}><X aria-hidden="true" className="h-3.5 w-3.5" /> Confirm</button>
          <button type="button" onClick={onCancel} className={`${btn} bg-bg-subtle text-text hover:bg-border`}>Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
      <button type="button" disabled={busy} onClick={() => onDecide("KEEP")} className={`${btn} bg-primary text-on-primary hover:bg-primary-hover`}><Check aria-hidden="true" className="h-3.5 w-3.5" /> {keepLabel}</button>
      <button type="button" disabled={busy} onClick={onStartRemove} className={`${btn} bg-bg-subtle text-text hover:bg-border`}><X aria-hidden="true" className="h-3.5 w-3.5" /> {removeLabel}</button>
    </div>
  );
}

/**
 * One queue for social content (Sprint 1): posts from new/low-trust accounts wait here before going live; reported or auto-hidden
 * posts and comments; DSA notices about other pages. "Remove" requires the reason the author will read (statement of reasons).
 */
export function SocialModerationQueue() {
  const [q, setQ] = useState<Queue | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    setQ(null);
    try { setQ(await api<Queue>("/api/admin/social-moderation")); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function decide(kind: Kind, id: string, decision: "KEEP" | "REMOVE") {
    if (busy) return;
    if (decision === "REMOVE" && reason.trim().length < 5) {
      setMsg({ ok: false, text: "Write the reason the author will see (at least 5 characters)." });
      return;
    }
    setBusy(id);
    setMsg(null);
    try {
      await api("/api/admin/social-moderation/decide", { method: "POST", body: JSON.stringify({ kind, id, decision, ...(decision === "REMOVE" ? { reason: reason.trim() } : {}) }) });
      setQ((cur) => cur && {
        pending: cur.pending.filter((x) => x.id !== id),
        reportedPosts: cur.reportedPosts.filter((x) => x.id !== id),
        reportedComments: cur.reportedComments.filter((x) => x.id !== id),
        notices: cur.notices.filter((x) => x.id !== id),
        qa: cur.qa.filter((x) => x.id !== id),
      });
      setRemoving(null);
      setReason("");
      setMsg({ ok: true, text: kind === "NOTICE" ? "Notice closed." : decision === "KEEP" ? "Done: it is live." : "Removed. The author was told why." });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setMsg({ ok: false, text: ERROR_TEXT[code ?? ""] ?? "Could not save the decision. Please try again." });
    } finally {
      setBusy(null);
    }
  }

  const actionProps = (kind: Kind, id: string) => ({
    kind, id, busy: busy === id, removing: removing === id, reason,
    onReason: setReason,
    onStartRemove: () => { setRemoving(id); setReason(""); setMsg(null); },
    onCancel: () => { setRemoving(null); setReason(""); },
    onDecide: (d: "KEEP" | "REMOVE") => decide(kind, id, d),
  });

  const post = (p: PostRow) => (
    <li key={p.id} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="shrink-0">
          {!p.mediaUrl ? <div className="flex h-28 w-28 items-center justify-center rounded-md bg-bg-subtle text-[11px] text-text-muted">Text only</div>
            : p.kind === "REEL" ? <video src={p.mediaUrl} controls preload="metadata" className="h-28 w-28 rounded-md bg-black object-cover"><track kind="captions" /></video>
            : <img src={p.mediaUrl} alt="" className="h-28 w-28 rounded-md bg-bg-subtle object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-text-muted">
            {p.kind === "REEL" ? <Film aria-hidden="true" className="me-1 inline h-3.5 w-3.5" /> : null}@{p.author.handle} · trust {p.author.trustBand.toLowerCase()} · joined {day(p.author.createdAt)} · posted {day(p.createdAt)}
            {p.status === "HIDDEN" ? <span className="ms-2 rounded-full bg-danger-bg px-2 py-0.5 font-semibold text-danger">Hidden after reports</span> : null}
          </p>
          {p.caption ? <p className="mt-1 line-clamp-5 whitespace-pre-wrap text-sm text-text">{p.caption}</p> : <p className="mt-1 text-sm italic text-text-muted">No caption</p>}
          <Reports rows={p.reports ?? []} />
        </div>
      </div>
      <Actions {...actionProps("POST", p.id)} keepLabel={p.status === "PUBLISHED" ? "Keep live" : "Approve"} removeLabel="Remove" />
    </li>
  );

  if (failed) return <section className="px-4 py-6 md:px-6"><QueueError>Could not load the queue. <button type="button" onClick={load} className="ms-2 font-semibold text-link underline">Retry</button></QueueError></section>;
  if (!q) return <section className="px-4 py-6 md:px-6"><QueueLoading label="Loading posts and reports…" /></section>;
  const empty = !q.pending.length && !q.reportedPosts.length && !q.reportedComments.length && !q.notices.length && !q.qa.length;

  return (
    <section aria-labelledby="sm-h" className="space-y-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="sm-h" className="text-2xl font-bold tracking-tight text-text">Posts &amp; reports</h1>
          <p className="mt-1 max-w-reading text-sm text-text-muted">
            Photo posts, reels and product questions/answers from new accounts wait here before they go live. Reported content and illegal-content notices from the public form also land here.
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-xs font-semibold text-text shadow-sm hover:bg-bg-subtle">
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>{msg.text}</p>}

      {empty ? (
        <div className="rounded-lg bg-surface px-6 py-12 text-center shadow-sm">
          <span className="apx-tile apx-tile-green mx-auto h-11 w-11 rounded-xl"><Inbox aria-hidden="true" className="h-5 w-5" /></span>
          <p className="mt-3 text-sm font-semibold text-text">Nothing to check</p>
          <p className="mt-1 text-xs text-text-muted">New posts from new accounts and new reports will appear here.</p>
        </div>
      ) : (
        <>
          {q.pending.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-text">Waiting for approval ({q.pending.length})</h2>
              <ul className="space-y-4">{q.pending.map(post)}</ul>
            </div>
          )}
          {q.reportedPosts.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-text">Reported posts ({q.reportedPosts.length})</h2>
              <ul className="space-y-4">{q.reportedPosts.map(post)}</ul>
            </div>
          )}
          {q.reportedComments.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-text">Reported comments ({q.reportedComments.length})</h2>
              <ul className="space-y-4">
                {q.reportedComments.map((c) => (
                  <li key={c.id} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
                    <p className="text-xs text-text-muted">
                      @{c.author.handle} · {day(c.createdAt)} · <a href={`/p/${c.postId}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-link hover:underline">open post</a>
                      {c.status === "HIDDEN" ? <span className="ms-2 rounded-full bg-danger-bg px-2 py-0.5 font-semibold text-danger">Hidden after reports</span> : null}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-text">{c.body}</p>
                    <Reports rows={c.reports} />
                    <Actions {...actionProps("COMMENT", c.id)} keepLabel="Keep" removeLabel="Remove" />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {q.qa.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-text">Product questions &amp; answers ({q.qa.length})</h2>
              <ul className="space-y-4">
                {q.qa.map((x) => (
                  <li key={x.id} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
                    <p className="text-xs text-text-muted">
                      {x.kind === "QUESTION" ? "Question" : "Answer"}{x.asSeller ? " (from the business)" : ""} · @{x.author.handle} · trust {x.author.trustBand.toLowerCase()} · {day(x.createdAt)} ·{" "}
                      <a href={`/products/${x.product.slug}#questions`} target="_blank" rel="noopener noreferrer" className="font-semibold text-link hover:underline">{x.product.name}</a>
                      {x.status === "PENDING" ? <span className="ms-2 rounded-full bg-bg-subtle px-2 py-0.5 font-semibold text-text">Waiting for approval</span> : null}
                      {x.status === "HIDDEN" ? <span className="ms-2 rounded-full bg-danger-bg px-2 py-0.5 font-semibold text-danger">Hidden after reports</span> : null}
                    </p>
                    {x.context && <p className="mt-1 text-xs italic text-text-muted">Q: {x.context}</p>}
                    <p className="mt-1 whitespace-pre-wrap text-sm text-text">{x.body}</p>
                    <Reports rows={x.reports} />
                    <Actions {...actionProps(x.kind, x.id)} keepLabel={x.status === "PUBLISHED" ? "Keep live" : "Approve"} removeLabel="Remove" />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {q.notices.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-text">Illegal-content notices ({q.notices.length})</h2>
              <ul className="space-y-4">
                {q.notices.map((n) => (
                  <li key={n.id} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
                    <p className="text-xs text-text-muted">
                      {reasonLabel(n.reason)} · received {day(n.createdAt)} · ref {n.id}{n.canReply ? " · the sender left an email" : ""}
                    </p>
                    {n.targetUrl && (
                      <a href={n.targetUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 break-all text-sm font-semibold text-link hover:underline">
                        <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />{n.targetUrl}
                      </a>
                    )}
                    {n.details && <p className="mt-1 whitespace-pre-wrap text-sm text-text">{n.details}</p>}
                    <Actions {...actionProps("NOTICE", n.id)} keepLabel="No action needed" removeLabel="Action taken" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
