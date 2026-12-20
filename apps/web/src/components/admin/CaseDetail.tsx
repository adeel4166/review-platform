"use client";

import { useEffect, useState } from "react";
import { t, type MessageKey } from "@/i18n/en";
import { formatScore, reasonList, type CaseDetail as Detail, type DecisionResult } from "@/lib/moderation-admin";
import { api } from "@/lib/upload";
import { Stars } from "../Stars";
import { VerifiedBadge } from "../VerifiedBadge";
import { DecisionPanel } from "./DecisionPanel";

/** Internal code the worker stores when the AI check could not run. */
const AI_FAILED = "ai_failure_dead_letter";

export function CaseDetailView({ detail, onDecided, onConflict, viewerId, selfAllowed }: { viewerId?: string; selfAllowed?: boolean; detail: Detail; onDecided: (r: Extract<DecisionResult, { ok: true }>) => void; onConflict?: () => void }) {
  const reasons = reasonList(detail.aiReasons);
  const own = !!viewerId && detail.review?.authorId === viewerId;
  const open = detail.state === "NEEDS_HUMAN" && (!own || selfAllowed);
  return (
    <section aria-labelledby={`detail-${detail.id}`} className="rounded-lg border border-border bg-surface p-4">
      <h2 id={`detail-${detail.id}`} className="text-lg font-semibold">{detail.state === "NEEDS_HUMAN" ? t("mod.detail.heading") : t(`mod.state.${detail.state}` as MessageKey)}</h2>
      {detail.review ? (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <Stars value={detail.review.rating} />
            <span className="text-text-muted">{t("mod.item.by", { handle: detail.review.author.handle })}</span>
            {detail.review.verifiedBuyer && <VerifiedBadge />}
          </div>
          <h3 className="mt-2 font-semibold">{detail.review.title}</h3>
          <p className="mt-1 whitespace-pre-wrap break-words">{detail.review.body}</p>
        </>
      ) : (
        <>
          <h3 className="mt-2 font-semibold">{t("mod.reply.heading")}</h3>
          <p className="mt-1 whitespace-pre-wrap break-words" data-testid="mod-reply-body">{detail.sellerReply?.body ?? ""}</p>
        </>
      )}

      <div className="mt-4 rounded-md bg-bg-subtle p-3 text-sm">
        <h3 className="font-semibold">{detail.state === "NEEDS_HUMAN" ? t("mod.detail.reasons") : t("mod.detail.ai")}</h3>
        {reasons.length ? <ul className="mt-1 list-disc pl-5">{reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          : <p className="mt-1 text-text-muted">{detail.decisionReason === AI_FAILED ? t("mod.detail.aiFailed") : detail.state === "NEEDS_HUMAN" ? t("mod.detail.noReasons") : t("mod.detail.noAiNotes")}</p>}
        {detail.aiScore !== null && (
          <p className="mt-1 text-xs text-text-muted">{t("mod.item.score", { score: formatScore(detail.aiScore) })} · {t("mod.detail.confidence", { value: formatScore(detail.aiConfidence) })}
            {detail.aiProvider ? ` · ${t("mod.detail.provider", { name: detail.aiProvider })}` : ""}</p>
        )}
      </div>

      {detail.review && <h3 className="mt-4 font-semibold">{t("mod.detail.media")}</h3>}
      {detail.review && (detail.review.media.length === 0 ? <p className="text-sm text-text-muted">{t("mod.detail.noMedia")}</p> : (
        <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {detail.review.media.map((m, i) => (
            <li key={m.id} className="text-sm">
              {m.mediumUrl && m.thumbUrl ? (
                <a href={m.mediumUrl} target="_blank" rel="noopener noreferrer">
                  <img src={m.thumbUrl} alt={t("mod.detail.mediaAlt", { n: i + 1 })} width={m.width ?? undefined} height={m.height ?? undefined} loading="lazy" className="h-auto w-full rounded-md border border-border" />
                </a>
              ) : null}
              <p className="text-text-muted">{t("mod.detail.mediaStatus", { status: m.status })}</p>
            </li>
          ))}
        </ul>
      ))}

      {detail.decisionReason && detail.decisionReason !== AI_FAILED && <p className="mt-4 text-sm">{t("mod.detail.decided", { reason: detail.decisionReason })}</p>}
      {own && selfAllowed && <p role="note" className="mt-4 rounded-md border border-border-strong p-3 text-sm">{t("mod.coi.owner")}</p>}
      {own && !selfAllowed && <p role="note" data-testid="coi-banner" className="mt-4 rounded-md border border-border-strong p-3">{t("mod.coi.banner")} <a href="/admin/team" className="font-semibold text-link underline">{t("mod.coi.team")}</a></p>}
      {open && <DecisionPanel caseId={detail.id} onDecided={onDecided} onConflict={onConflict} />}
    </section>
  );
}

/** Loads one case (with signed media URLs) and renders it. */
export function CaseDetailLoader({ id, onDecided, onConflict, onClose, viewerId, selfAllowed }: { viewerId?: string; selfAllowed?: boolean; id: string; onDecided: (r: Extract<DecisionResult, { ok: true }>) => void; onConflict: () => void; onClose: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setDetail(null); setFailed(false);
    api<Detail>(`/api/admin/moderation/${encodeURIComponent(id)}`).then((d) => live && setDetail(d), () => live && setFailed(true));
    return () => { live = false; };
  }, [id]);
  return (
    <div>
      <button type="button" onClick={onClose} className="mb-2 min-h-target text-link underline lg:hidden">{t("mod.close")}</button>
      {failed ? <p role="alert">{t("mod.loadError")}</p> : !detail ? <p role="status">{t("mod.loading")}</p> : <CaseDetailView viewerId={viewerId} selfAllowed={selfAllowed} detail={detail} onDecided={onDecided} onConflict={onConflict} />}
    </div>
  );
}
