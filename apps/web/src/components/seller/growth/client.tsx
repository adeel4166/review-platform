"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/en";
import { ApiError, api } from "@/lib/upload";
import { SellerReplyBox, type OwnReply } from "@/components/seller/SellerReplyBox";
import { CopyButton, field, primaryBtn, secondaryBtn } from "@/components/seller/ui";

const small = "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-text hover:bg-bg-subtle disabled:opacity-60";

/** Error code -> message key for the seller growth tools (falls back to a generic message). */
function errKey(e: unknown): MessageKey {
  const code = e instanceof ApiError ? e.code : "";
  const map: Record<string, MessageKey> = {
    pro_required: "sg.err.pro",
    ai_unavailable: "sg.err.ai",
    rate_limited: "sg.err.rate",
    request_limit: "sg.err.requestLimit",
    dispute_limit: "sg.err.disputeLimit",
    template_limit: "sg.err.templateLimit",
    validation_error: "sg.err.validation",
    forbidden: "sg.err.forbidden",
    EMAIL_NOT_VERIFIED: "sg.err.emailVerify",
  };
  return map[code] ?? "sg.err.generic";
}

export interface Template { id: string; title: string; body: string }

/** One inbox row's reply composer with template picker and (Pro) AI draft. */
export function InboxReply(props: {
  sellerId: string; reviewId: string; reviewer: string; product: string; sellerName: string;
  initial: OwnReply | null; templates: Template[]; isPro: boolean;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <SellerReplyBox
      reviewId={props.reviewId}
      reviewer={props.reviewer}
      sellerName={props.sellerName}
      initial={props.initial}
      tools={(put) => (
        <div className="flex flex-wrap items-center gap-2">
          {props.templates.length > 0 && (
            <select
              aria-label={t("sg.inbox.useTemplate")}
              className="rounded-md border border-border bg-surface px-2 py-1 text-xs"
              defaultValue=""
              onChange={(e) => {
                const tpl = props.templates.find((x) => x.id === e.target.value);
                if (tpl) put(tpl.body.replace(/\{name\}/gi, props.reviewer).replace(/\{product\}/gi, props.product));
                e.target.value = "";
              }}
            >
              <option value="">{t("sg.inbox.useTemplate")}</option>
              {props.templates.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          )}
          <button
            type="button"
            className={small}
            disabled={busy || !props.isPro}
            title={props.isPro ? undefined : t("sg.err.pro")}
            onClick={async () => {
              setBusy(true); setMsg("");
              try {
                const r = await api<{ draft: string }>(`/api/sellers/${props.sellerId}/reviews/${props.reviewId}/reply-draft`, { method: "POST", body: "{}" });
                put(r.draft);
                setMsg(t("sg.inbox.aiDone"));
              } catch (e) { setMsg(t(errKey(e))); }
              setBusy(false);
            }}
          >
            ✨ {busy ? t("sg.inbox.aiBusy") : t("sg.inbox.ai")}{!props.isPro && " · Pro"}
          </button>
          <span role="status" className="text-xs text-text-muted">{msg}</span>
        </div>
      )}
    />
  );
}

const REASONS = ["FAKE_OR_MISLEADING", "CONFLICT_OF_INTEREST", "SPAM", "OFF_TOPIC", "HARASSMENT_OR_HATE", "PERSONAL_INFORMATION", "OTHER"] as const;

/** Ask moderators to check a review. It stays live until they decide; capped per business. */
export function DisputeButton({ sellerId, reviewId, existing }: { sellerId: string; reviewId: string; existing: string | null }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("FAKE_OR_MISLEADING");
  const [details, setDetails] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (existing) return <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-text-muted">{t("sg.dispute.status", { status: t(`sg.dispute.st.${existing}` as MessageKey) })}</span>;
  if (!open) return <button type="button" className={small} onClick={() => setOpen(true)}>{t("sg.dispute.cta")}</button>;
  return (
    <form
      className="mt-2 w-full space-y-2 rounded-md border border-border bg-bg-subtle p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (details.trim().length < 10) { setMsg(t("sg.dispute.short")); return; }
        setBusy(true); setMsg("");
        try {
          await api(`/api/sellers/${sellerId}/reviews/${reviewId}/dispute`, { method: "POST", body: JSON.stringify({ reason, details: details.trim() }) });
          setMsg(t("sg.dispute.sent"));
          setOpen(false);
          router.refresh();
        } catch (err) { setMsg(t(errKey(err))); }
        setBusy(false);
      }}
    >
      <p className="text-xs text-text-muted">{t("sg.dispute.note")}</p>
      <label className="block text-xs font-semibold">{t("sg.dispute.reason")}
        <select value={reason} onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])} className={field}>
          {REASONS.map((r) => <option key={r} value={r}>{t(`sg.reason.${r}` as MessageKey)}</option>)}
        </select>
      </label>
      <label className="block text-xs font-semibold">{t("sg.dispute.details")}
        <textarea rows={3} maxLength={900} value={details} onChange={(e) => setDetails(e.target.value)} className={field} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={small}>{t("sg.dispute.submit")}</button>
        <button type="button" className={small} onClick={() => setOpen(false)}>{t("reply.composer.cancel")}</button>
      </div>
      <p role="status" className="text-xs">{msg}</p>
    </form>
  );
}

/** Saved replies: add / delete. */
export function TemplateManager({ sellerId, initial }: { sellerId: string; initial: Template[] }) {
  const t = useT();
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <details className="rounded-lg border border-border bg-bg-subtle/40 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-text">{t("sg.tpl.title", { count: items.length })}</summary>
      <p className="mt-2 text-xs text-text-muted">{t("sg.tpl.help")}</p>
      <ul className="mt-3 space-y-2">
        {items.map((x) => (
          <li key={x.id} className="flex items-start justify-between gap-3 rounded-md bg-surface p-3 text-sm">
            <div className="min-w-0"><p className="font-semibold">{x.title}</p><p className="mt-0.5 line-clamp-2 text-xs text-text-muted">{x.body}</p></div>
            <button type="button" className={small} onClick={async () => {
              try { await api(`/api/sellers/${sellerId}/reply-templates/${x.id}`, { method: "DELETE" }); setItems((v) => v.filter((y) => y.id !== x.id)); }
              catch (e) { setMsg(t(errKey(e))); }
            }}>{t("sg.tpl.delete")}</button>
          </li>
        ))}
      </ul>
      <form className="mt-3 space-y-2" onSubmit={async (e) => {
        e.preventDefault();
        setMsg("");
        try {
          const row = await api<Template>(`/api/sellers/${sellerId}/reply-templates`, { method: "POST", body: JSON.stringify({ title: title.trim(), body: body.trim() }) });
          setItems((v) => [...v, row]); setTitle(""); setBody("");
        } catch (err) { setMsg(t(errKey(err))); }
      }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder={t("sg.tpl.name")} aria-label={t("sg.tpl.name")} className={field} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} required rows={3} placeholder={t("sg.tpl.body")} aria-label={t("sg.tpl.body")} className={field} />
        <button type="submit" className={secondaryBtn}>{t("sg.tpl.add")}</button>
        <p role="status" className="text-xs">{msg}</p>
      </form>
    </details>
  );
}

/** Pure CSV / paste parser mirrored from the server (the server validates again). */
function parseList(text: string): { email: string; name?: string }[] {
  const out: { email: string; name?: string }[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const email = cells.find((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c))?.toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    const name = cells.find((c) => c && !c.includes("@"));
    out.push(name ? { email, name: name.slice(0, 120) } : { email });
  }
  return out;
}

/** "Get reviews": email (one, pasted list or CSV file) and shareable links for WhatsApp / SMS. */
export function RequestForm({ sellerId, products, canSend }: { sellerId: string; products: { id: string; name: string }[]; canSend: boolean }) {
  const t = useT();
  const router = useRouter();
  const [tab, setTab] = useState<"email" | "link" | "qr">("email");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [list, setList] = useState("");
  const [count, setCount] = useState(1);
  const [links, setLinks] = useState<{ id: string; url: string; whatsapp: string }[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const recipients = useMemo(() => parseList(list), [list]);

  if (!products.length) return <p className="text-sm text-text-muted">{t("sg.req.noProducts")}</p>;
  if (!canSend) return <p className="text-sm text-text-muted">{t("sg.req.noPermission")}</p>;

  async function send(body: unknown) {
    setBusy(true); setMsg("");
    try {
      const r = await api<{ created: number; skipped: number; links: { id: string; url: string; whatsapp: string }[] }>(`/api/sellers/${sellerId}/review-requests`, { method: "POST", body: JSON.stringify(body) });
      if (r.links.length) setLinks(r.links);
      else { setMsg(t("sg.req.sent", { created: r.created, skipped: r.skipped })); setList(""); }
      router.refresh();
    } catch (e) { setMsg(t(errKey(e))); }
    setBusy(false);
  }

  const tabBtn = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-semibold ${on ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted"}`;
  return (
    <div className="space-y-4">
      <label className="block text-sm font-semibold">{t("sg.req.product")}
        <select value={productId} onChange={(e) => setProductId(e.target.value)} className={field}>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <div className="flex gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "email"} className={tabBtn(tab === "email")} onClick={() => setTab("email")}>{t("sg.req.tabEmail")}</button>
        <button type="button" role="tab" aria-selected={tab === "link"} className={tabBtn(tab === "link")} onClick={() => setTab("link")}>{t("sg.req.tabLink")}</button>
        <button type="button" role="tab" aria-selected={tab === "qr"} className={tabBtn(tab === "qr")} onClick={() => setTab("qr")}>{t("sg.req.tabQr")}</button>
      </div>

      {tab === "qr" ? (
        <div className="flex flex-wrap items-start gap-5">
          <img src={`/api/sellers/${sellerId}/products/${productId}/qr`} alt={t("sg.req.qrAlt")} width={200} height={200} className="rounded-md border border-border bg-white p-2" />
          <div className="max-w-sm space-y-3">
            <p className="text-sm text-text-muted">{t("sg.req.qrHelp")}</p>
            <a href={`/api/sellers/${sellerId}/products/${productId}/qr?download=1`} className={primaryBtn}>{t("sg.req.qrDownload")}</a>
          </div>
        </div>
      ) : tab === "email" ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (recipients.length) void send({ channel: "EMAIL", productId, recipients }); }}>
          <label className="block text-sm font-semibold">{t("sg.req.emails")}
            <textarea rows={6} value={list} onChange={(e) => setList(e.target.value)} placeholder={"ali@example.com, Ali\nsara@example.com"} className={field} />
          </label>
          <label className="block text-xs text-text-muted">{t("sg.req.csv")}
            <input type="file" accept=".csv,text/csv,text/plain" className="mt-1 block text-xs" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f && f.size < 512_000) setList(await f.text());
            }} />
          </label>
          <p className="text-xs text-text-muted">{t("sg.req.found", { count: recipients.length })} · {t("sg.req.fair")}</p>
          <button type="submit" disabled={busy || !recipients.length} className={primaryBtn}>{busy ? t("sg.req.sending") : t("sg.req.send", { count: recipients.length })}</button>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-text-muted">{t("sg.req.linkHelp")}</p>
          <div className="flex items-end gap-2">
            <label className="text-sm font-semibold">{t("sg.req.howMany")}
              <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className={`${field} w-24`} />
            </label>
            <button type="button" disabled={busy} className={primaryBtn} onClick={() => void send({ channel: "LINK", productId, count })}>{t("sg.req.makeLinks")}</button>
          </div>
          {links.length > 0 && (
            <ul className="space-y-2">
              {links.map((l, i) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-md bg-bg-subtle p-2 text-xs">
                  <span className="font-semibold">#{i + 1}</span>
                  <a href={l.whatsapp} target="_blank" rel="noopener noreferrer" className="rounded-md bg-[#25D366] px-2.5 py-1 font-semibold text-white">WhatsApp</a>
                  <CopyButton text={l.url} what={t("sg.req.link")} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p role="status" className="text-sm">{msg}</p>
    </div>
  );
}

export interface ProfileValues { description: string | null; websiteUrl: string | null; contactEmail: string | null; contactPhone: string | null; whatsapp: string | null }

/** Public business details. Empty fields are hidden on the business page. */
export function ProfileForm({ sellerId, initial, canEdit }: { sellerId: string; initial: ProfileValues; canEdit: boolean }) {
  const t = useT();
  const router = useRouter();
  const [v, setV] = useState({
    description: initial.description ?? "", websiteUrl: initial.websiteUrl ?? "", contactEmail: initial.contactEmail ?? "",
    contactPhone: initial.contactPhone ?? "", whatsapp: initial.whatsapp ?? "",
  });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setMsg("");
      try {
        await api(`/api/sellers/${sellerId}/profile`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]))) });
        setMsg(t("sg.profile.saved"));
        router.refresh();
      } catch (err) { setMsg(t(errKey(err))); }
      setBusy(false);
    }}>
      <fieldset disabled={!canEdit || busy} className="space-y-4">
        <label className="block text-sm font-semibold">{t("sg.profile.about")}
          <textarea rows={5} maxLength={2000} value={v.description} onChange={set("description")} className={field} />
        </label>
        <label className="block text-sm font-semibold">{t("sg.profile.website")}
          <input type="url" maxLength={2048} placeholder="https://" value={v.websiteUrl} onChange={set("websiteUrl")} className={field} />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-semibold">{t("sg.profile.email")}
            <input type="email" maxLength={254} value={v.contactEmail} onChange={set("contactEmail")} className={field} />
          </label>
          <label className="block text-sm font-semibold">{t("sg.profile.phone")}
            <input type="tel" maxLength={20} placeholder="+92 300 1234567" value={v.contactPhone} onChange={set("contactPhone")} className={field} />
          </label>
          <label className="block text-sm font-semibold">WhatsApp
            <input type="tel" maxLength={20} placeholder="+92 300 1234567" value={v.whatsapp} onChange={set("whatsapp")} className={field} />
          </label>
        </div>
        {canEdit && <button type="submit" className={primaryBtn}>{busy ? t("sg.profile.saving") : t("sg.profile.save")}</button>}
      </fieldset>
      {!canEdit && <p className="text-xs text-text-muted">{t("sg.req.noPermission")}</p>}
      <p role="status" className="text-sm">{msg}</p>
    </form>
  );
}
