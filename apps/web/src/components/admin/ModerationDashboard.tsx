"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n/en";
import {
  CASE_STATES, defaultFilters, queueQueryString, removeCase, shortcutFor,
  type DecisionResult, type Filters, type QueuePage,
} from "@/lib/moderation-admin";
import { api } from "@/lib/upload";
import { AuditLog } from "./AuditLog";
import { CaseDetailLoader } from "./CaseDetail";
import { QueueList } from "./QueueList";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton, SkeletonRegion } from "@/components/ui/Skeleton";

const input = "mt-1 block min-h-target w-full rounded-md border border-transparent bg-bg px-3 focus:outline-hidden focus:ring-2 focus:ring-primary";

export function ModerationDashboard({ viewerId, selfAllowed }: { viewerId?: string; selfAllowed?: boolean } = {}) {
  const [tab, setTab] = useState<"queue" | "audit">("queue");
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [data, setData] = useState<QueuePage | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [auditKey, setAuditKey] = useState(0);
  const [shortcuts, setShortcuts] = useState(true);
  const [focusIdx, setFocusIdx] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const [now] = useState(() => Date.now());

  const load = useCallback(() => {
    setFailed(false);
    api<QueuePage>(`/api/admin/moderation?${queueQueryString(filters)}`).then((d) => {
      setData(d);
      // Inbox style: on a wide screen the first item is already open, with its Approve and Reject buttons.
      if (window.matchMedia?.("(min-width: 1024px)").matches) setOpenId((id) => id ?? d.items[0]?.id ?? null);
    }, () => setFailed(true));
  }, [filters]);
  useEffect(load, [load]);

  const set = (patch: Partial<Filters>) => { setData(null); setOpenId(null); setFilters((f) => ({ ...f, page: 1, ...patch })); };

  // Decision succeeded: update the list in place (no reload) and tell assistive tech.
  const onDecided = (r: Extract<DecisionResult, { ok: true }>) => {
    const next = data ? removeCase(data, r.id) : null;
    setData(next);
    setOpenId(window.matchMedia?.("(min-width: 1024px)").matches ? next?.items[0]?.id ?? null : null);
    setNotice(t(r.state === "APPROVED" ? "mod.decision.approved" : "mod.decision.rejected"));
    setAuditKey((k) => k + 1);
  };

  // Keyboard path (A11Y-004, WCAG 2.1.4): J/K move, A approves, R rejects (focuses the reason first); off-switch below.
  useEffect(() => {
    if (tab !== "queue") return;
    function onKey(e: KeyboardEvent) {
      const act = shortcutFor({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: e.target as HTMLElement | null }, shortcuts);
      if (!act) return;
      const items = data?.items ?? [];
      if (act === "next" || act === "prev") {
        if (!items.length) return;
        e.preventDefault();
        const i = Math.min(items.length - 1, Math.max(0, act === "next" ? focusIdx + 1 : focusIdx - 1));
        setFocusIdx(i);
        listRef.current?.querySelector<HTMLElement>(`[data-case-id="${items[i]!.id}"] button`)?.focus();
        setNotice(t("mod.queue.focused", { n: i + 1, total: items.length }));
      } else if (act === "approve") {
        e.preventDefault(); document.getElementById("decision-approve")?.click();
      } else if (act === "reject") {
        e.preventDefault();
        const box = document.querySelector<HTMLTextAreaElement>("textarea[id^='reason-']");
        if (box && box.value.trim().length < 3) box.focus(); else document.getElementById("decision-reject")?.click();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tab, shortcuts, data, focusIdx]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const pill = (on: boolean, label: string, onClick: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-target rounded-full border px-4 text-sm font-semibold ${on ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-text-muted hover:border-primary hover:text-link"}`}>{label}</button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("mod.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">{t("mod.intro")}</p>
        </div>
        <div role="group" aria-label={t("mod.tabs.label")} className="flex gap-2">
          {pill(tab === "queue", t("mod.tab.queue"), () => setTab("queue"))}{pill(tab === "audit", t("mod.tab.audit"), () => setTab("audit"))}
        </div>
      </div>
      <p role="status" className="mt-1 min-h-[1.5rem] text-sm font-semibold text-success">{notice}</p>

      {tab === "audit" ? <AuditLog refreshKey={auditKey} /> : (
        <>
          <div role="group" aria-label={t("mod.subject.label")} className="flex flex-wrap gap-2">
            {(["REVIEW", "SELLER_REPLY"] as const).map((v) => pill(filters.subjectType === v, t(`mod.subject.${v}`), () => set({ subjectType: v, hasMedia: "any" })))}
          </div>
          <div role="group" aria-label={t("mod.filter.state")} className="mt-2 flex flex-wrap gap-2">
            {CASE_STATES.map((s) => pill(filters.state === s, t(`mod.state.${s}`), () => set({ state: s })))}
          </div>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer py-2 font-semibold text-link">{t("mod.filter.more")}</summary>
            <form className="grid gap-3 rounded-lg border border-border bg-surface p-3 sm:grid-cols-3" onSubmit={(e) => e.preventDefault()}>
              <div>
                <label htmlFor="f-min" className="font-medium">{t("mod.filter.minScore")}</label>
                <input id="f-min" inputMode="decimal" className={input} value={filters.minScore} onChange={(e) => set({ minScore: e.target.value })} />
              </div>
              <div>
                <label htmlFor="f-max" className="font-medium">{t("mod.filter.maxScore")}</label>
                <input id="f-max" inputMode="decimal" className={input} value={filters.maxScore} onChange={(e) => set({ maxScore: e.target.value })} />
              </div>
              <div>
                <label htmlFor="f-media" className="font-medium">{t("mod.filter.media")}</label>
                <select id="f-media" className={input} value={filters.hasMedia} onChange={(e) => set({ hasMedia: e.target.value as Filters["hasMedia"] })}>
                  {(["any", "true", "false"] as const).map((v) => <option key={v} value={v}>{t(`mod.filter.media.${v}`)}</option>)}
                </select>
              </div>
            </form>
          </details>

          {failed ? <div role="alert" className="mt-4 rounded-lg bg-danger-bg p-3 text-danger">{t("staff.queue.error")} <button type="button" className="min-h-target font-semibold underline" onClick={load}>{t("mod.retry")}</button></div>
            : !data ? <SkeletonRegion className="mt-4 space-y-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 w-full" />)}</SkeletonRegion> : data.total === 0 && data.items.length === 0 ? (
              <div className="mt-4"><EmptyState title={t("staff.queue.clear.title")} description={t("staff.queue.clear.body")} level={2} /></div>
            ) : (
              <>
                <p className="mt-3 text-sm text-text-muted">{t("mod.count", { total: data.total })}</p>
                <div className="mt-2 grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
                  <div ref={listRef}><QueueList now={now} items={data.items} selectedId={openId} onOpen={(id) => { setNotice(""); setOpenId(id); }} /></div>
                  {openId && <CaseDetailLoader viewerId={viewerId} selfAllowed={selfAllowed} id={openId} onDecided={onDecided} onConflict={() => { setOpenId(null); load(); }} onClose={() => setOpenId(null)} />}
                </div>
                {pages > 1 && (
                  <div className="mt-4 flex items-center gap-3">
                    <button type="button" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })} className="min-h-target rounded-md border border-border-strong px-3 disabled:opacity-60">{t("pagination.prev")}</button>
                    <span>{t("mod.page", { page: filters.page, pages })}</span>
                    <button type="button" disabled={filters.page >= pages} onClick={() => set({ page: filters.page + 1 })} className="min-h-target rounded-md border border-border-strong px-3 disabled:opacity-60">{t("pagination.next")}</button>
                  </div>
                )}
              </>
            )}

          <details className="mt-6 text-sm text-text-muted">
            <summary className="cursor-pointer py-2">{t("mod.shortcuts.toggle")}</summary>
            <label className="inline-flex min-h-target items-center gap-2"><input type="checkbox" checked={shortcuts} onChange={(e) => setShortcuts(e.target.checked)} />{t("mod.shortcuts.on")}</label>
            <p id="shortcut-help">{t("mod.shortcuts.help")}</p>
          </details>
        </>
      )}
    </div>
  );
}
