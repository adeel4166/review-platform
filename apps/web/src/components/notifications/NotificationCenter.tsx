"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Bell, CheckCheck, Heart, MessageCircle, Settings, ShieldAlert, Star, UserPlus } from "lucide-react";
import { en, t as enT, type MessageKey } from "@/i18n/en";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/format";
import { api } from "@/lib/upload";
import { Avatar } from "../ui/Avatar";

export interface Pref { type: string; channel: "IN_APP" | "EMAIL"; enabled: boolean; mandatory: boolean }
interface NotifData {
  rating?: number;
  productName?: string;
  sellerId?: string;
  actorHandle?: string;
  actorName?: string;
  kind?: string;
  preview?: string;
  /** Social moderation decisions: "post" | "reel" | "comment", and the reason the moderator wrote (statement of reasons). */
  subject?: string;
  reason?: string;
  productSlug?: string;
  /** Admin announcements. */
  title?: string;
  body?: string;
  url?: string | null;
}
interface Notif {
  id: string;
  type: string;
  entityType: string | null;
  entityId: string | null;
  data?: NotifData | null;
  readAt: string | null;
  createdAt: string;
}

const SOCIAL_PREF_TYPES = new Set(["POST_LIKED", "POST_COMMENTED", "NEW_FOLLOWER"]);
const REVIEW_PREF_TYPES = new Set(["REVIEW_PUBLISHED", "REVIEW_VOTED_HELPFUL", "SELLER_REPLIED", "FOLLOWED_PRODUCT_REVIEWED"]);
const SELLER_ONLY_TYPES = new Set(["CLAIM_VERIFIED", "CLAIM_REJECTED", "SELLER_NEW_REVIEW"]);

type Filter = "all" | "unread" | "social" | "shop";
/** Shop side: reviews, seller replies, questions and business alerts. Everything else that is not Social is account/safety. */
const SHOP_TYPES = new Set([...REVIEW_PREF_TYPES, ...SELLER_ONLY_TYPES, "QUESTION_ASKED", "QUESTION_ANSWERED", "PROOF_VERIFIED", "PROOF_REJECTED"]);
const isShopType = (type: string) => SHOP_TYPES.has(type);

export const groupPrefs = (rows: Pref[]) => {
  const m = new Map<string, Pref[]>();
  for (const r of rows) m.set(r.type, [...(m.get(r.type) ?? []), r]);
  return [...m.entries()];
};

export const typeLabel = (type: string, t: T = enT): string => {
  const k = `notif.type.${type}`;
  return k in en ? t(k as MessageKey) : type;
};

export const notifHref = (n: { type: string; entityType: string | null; entityId: string | null; data?: NotifData | null }) => {
  if (n.entityType === "SocialPost" && n.entityId) return `/p/${n.entityId}`;
  if (n.entityType === "ProductQA" && n.data?.productSlug) return `/products/${n.data.productSlug}#questions`;
  if (n.type === "NEW_FOLLOWER" && n.data?.actorHandle) return `/u/${n.data.actorHandle}`;
  if (n.entityType === "ModerationCase" && n.entityId) return `/decisions/${n.entityId}`;
  if (n.entityType === "Appeal" && n.entityId) return `/appeals/${n.entityId}`;
  // Notifications about the user's own reviews, proofs and reports land on "My reviews", where each item shows its status.
  if (OWN_CONTENT_TYPES.has(n.type)) return "/account/submissions";
  if (n.type === "SELLER_NEW_REVIEW" && n.data?.sellerId) return `/seller/${encodeURIComponent(n.data.sellerId)}?view=reviews&filter=unreplied`;
  if (SELLER_ONLY_TYPES.has(n.type)) return "/seller";
  if (n.type === "SYSTEM_ANNOUNCEMENT" && n.data?.url?.startsWith("/") && !n.data.url.startsWith("//")) return n.data.url;
  if (n.type === "SECURITY_ALERT") return "/account/security/2fa/setup";
  if (n.type === "FOLLOWED_PRODUCT_REVIEWED") return "/products";
  return null;
};

const OWN_CONTENT_TYPES = new Set(["REVIEW_PUBLISHED", "REVIEW_VOTED_HELPFUL", "SELLER_REPLIED", "PROOF_VERIFIED", "PROOF_REJECTED", "VERIFIED_LABEL_REVOKED", "REPORT_RESOLVED", "MEDIA_REJECTED"]);

/** "post" | "reel" | "comment" from the moderation payload, translated when known. */
function subjectLabel(subject: string, t: T): string {
  const k = `notif.center.subject.${subject}`;
  return k in en ? t(k as MessageKey) : subject;
}

function notifMessage(n: Notif, t: T = enT): { actor: string | null; action: string; preview: string | null } {
  const actor = n.data?.actorHandle ? `@${n.data.actorHandle}` : null;
  if (n.type === "POST_LIKED") {
    return {
      actor,
      action: n.data?.kind === "REEL" ? t("notif.center.likedReel") : t("notif.center.likedPhoto"),
      preview: n.data?.preview || null,
    };
  }
  if (n.type === "POST_COMMENTED") {
    return {
      actor,
      action: n.data?.kind === "REEL" ? t("notif.center.commentedReel") : t("notif.center.commentedPhoto"),
      preview: n.data?.preview ? `"${n.data.preview}"` : null,
    };
  }
  if (n.type === "NEW_FOLLOWER") {
    return { actor, action: t("notif.center.followed"), preview: null };
  }
  if (n.type === "CONTENT_REMOVED" && n.data?.subject) {
    return { actor: null, action: t("notif.center.removed", { subject: subjectLabel(n.data.subject, t), reason: n.data.reason || t("notif.center.removed.defaultReason") }), preview: n.data.preview ? `"${n.data.preview}"` : null };
  }
  if (n.type === "SYSTEM_ANNOUNCEMENT" && n.data?.title) return { actor: null, action: n.data.title, preview: n.data.body || null };
  if (n.type === "SELLER_NEW_REVIEW") return { actor: null, action: t("notif.center.sellerNewReview", { rating: String(n.data?.rating ?? ""), product: n.data?.productName ?? "" }), preview: null };
  if (n.type === "QUESTION_ASKED") return { actor, action: t("notif.center.questionAsked"), preview: n.data?.preview || null };
  if (n.type === "QUESTION_ANSWERED") return { actor, action: t("notif.center.questionAnswered"), preview: n.data?.preview || null };
  if (n.type === "CONTENT_RESTORED" && n.data?.subject) {
    return { actor: null, action: t("notif.center.restored", { subject: subjectLabel(n.data.subject, t) }), preview: n.data.preview ? `"${n.data.preview}"` : null };
  }
  return { actor: null, action: typeLabel(n.type, t), preview: null };
}

function notifIcon(type: string) {
  if (type === "POST_LIKED") return { Icon: Heart, cls: "apx-tile-red", fill: true };
  if (type === "POST_COMMENTED") return { Icon: MessageCircle, cls: "apx-tile-purple", fill: false };
  if (type === "NEW_FOLLOWER") return { Icon: UserPlus, cls: "apx-tile-blue", fill: false };
  if (type === "REVIEW_PUBLISHED" || type === "PROOF_VERIFIED") return { Icon: BadgeCheck, cls: "apx-tile-green", fill: false };
  if (type === "REVIEW_VOTED_HELPFUL" || type === "SELLER_REPLIED" || type === "SELLER_NEW_REVIEW") return { Icon: Star, cls: "apx-tile-orange", fill: false };
  if (type === "SECURITY_ALERT" || type === "ENFORCEMENT_ISSUED") return { Icon: ShieldAlert, cls: "apx-tile-red", fill: false };
  return { Icon: Bell, cls: "apx-tile-mint", fill: false };
}

/** Instagram-style Notifications Activity Feed + clean, role-relevant Alert Preferences. */
export function NotificationCenter({ isSellerOrStaff = false }: { isSellerOrStaff?: boolean }) {
  const t = useT();
  const [tab, setTab] = useState<"activity" | "settings">("activity");
  const [filter, setFilter] = useState<Filter>("all");
  const [prefs, setPrefs] = useState<Pref[] | null>(null);
  const [items, setItems] = useState<Notif[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    api<{ items: Notif[]; unread: number }>("/api/me/notifications").then(
      (r) => {
        setItems(r.items);
        setUnread(r.unread);
      },
      () => setItems([]),
    );
    api<{ items: Pref[] }>("/api/me/notification-preferences").then(
      (r) => setPrefs(r.items),
      () => setPrefs([]),
    );
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10_000);
    return () => clearInterval(timer);
  }, [load]);

  async function toggle(p: Pref, enabled: boolean) {
    setPrefs((rows) => rows?.map((r) => (r.type === p.type && r.channel === p.channel ? { ...r, enabled } : r)) ?? null);
    try {
      await api("/api/me/notification-preferences", { method: "PUT", body: JSON.stringify({ type: p.type, channel: p.channel, enabled }) });
      setMsg(t("notif.saved"));
    } catch {
      setMsg(t("notif.err"));
      load();
    }
  }

  async function markOneRead(id: string) {
    setItems((list) => list?.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? "read" } : n)) ?? null);
    setUnread((c) => Math.max(0, c - 1));
    await api("/api/me/notifications/read", { method: "POST", body: JSON.stringify({ ids: [id] }) }).catch(() => undefined);
  }

  async function readAll() {
    setItems((list) => list?.map((n) => ({ ...n, readAt: n.readAt ?? "read" })) ?? null);
    setUnread(0);
    await api("/api/me/notifications/read", { method: "POST", body: JSON.stringify({ all: true }) }).catch(() => undefined);
  }

  const visibleItems = (items ?? []).filter((n) =>
    filter === "unread" ? !n.readAt : filter === "social" ? SOCIAL_PREF_TYPES.has(n.type) : filter === "shop" ? isShopType(n.type) : true);
  const relevantPrefs = (prefs ?? []).filter((p) => {
    if (!isSellerOrStaff && SELLER_ONLY_TYPES.has(p.type)) return false;
    return SOCIAL_PREF_TYPES.has(p.type) || REVIEW_PREF_TYPES.has(p.type) || (isSellerOrStaff && SELLER_ONLY_TYPES.has(p.type));
  });

  return (
    <div className="mt-4 space-y-5">
      {/* Clean Tab Switcher: Activity | Alert settings */}
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div role="tablist" aria-label={t("notif.center.view")} className="inline-flex rounded-full bg-surface p-1 shadow-xs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "activity"}
            onClick={() => setTab("activity")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[0.85rem] font-semibold transition-colors ${tab === "activity" ? "bg-primary text-on-primary shadow-glow" : "text-text-muted hover:text-link"}`}
          >
            <Bell aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{t("notif.center.activity")}</span>
            {unread > 0 && (
              <span className="rounded-full bg-[#f9197f] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{unread}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "settings"}
            onClick={() => setTab("settings")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[0.85rem] font-semibold transition-colors ${tab === "settings" ? "bg-primary text-on-primary shadow-glow" : "text-text-muted hover:text-link"}`}
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{t("notif.center.preferences")}</span>
          </button>
        </div>

        {tab === "activity" && unread > 0 && (
          <button
            type="button"
            onClick={readAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary-subtle px-4 text-[0.8rem] font-semibold text-on-primary-subtle transition-colors hover:bg-primary hover:text-on-primary"
          >
            <CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{t("notif.center.markAllRead")}</span>
          </button>
        )}
      </div>

      {tab === "activity" ? (
        <section aria-label={t("notif.center.activity")}>
          {/* Filter Pills: All / Unread */}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {([
              ["all", t("notif.center.filter.all")],
              ["unread", `${t("notif.center.unread")}${unread > 0 ? ` (${unread})` : ""}`],
              ["social", t("mode.social")],
              ["shop", t("mode.shop")],
            ] as [Filter, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={`rounded-full border px-3.5 py-1 text-[0.85rem] font-semibold transition-colors ${filter === key ? "border-primary bg-primary text-on-primary shadow-glow" : "border-surface bg-surface text-text-muted hover:border-primary hover:bg-primary hover:text-on-primary"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {!items ? (
            <p role="status" className="py-8 text-center text-sm text-text-muted">{t("mod.loading")}</p>
          ) : visibleItems.length === 0 ? (
            <div className="rounded-lg bg-surface px-6 py-12 text-center shadow-sm">
              <span className="apx-tile apx-tile-purple mx-auto h-14 w-14 rounded-2xl">
                <Bell aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <p className="mt-3 text-sm font-semibold text-text">
                {filter === "unread" ? t("notif.center.caughtUp") : t("notif.center.emptyTitle")}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {t("notif.center.emptyBody")}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {visibleItems.map((n) => {
                const href = notifHref(n);
                const info = notifMessage(n, t);
                const { Icon, cls, fill } = notifIcon(n.type);
                const dateLabel = n.createdAt ? n.createdAt.slice(0, 10) : "";
                const isUnread = !n.readAt;

                const rowContent = (
                  <div className={`apx-nudge flex items-center gap-4 rounded-[13px] bg-surface px-5 py-4 shadow-sm ${isUnread ? "apx-unread-rail" : ""}`}>
                    <div className="relative shrink-0">
                      {n.data?.actorName ? (
                        <Avatar name={n.data.actorName} size="lg" className="!h-14 !w-14" />
                      ) : (
                        <span className={`apx-tile h-14 w-14 rounded-2xl ${cls}`}>
                          <Icon aria-hidden="true" className={`h-6 w-6 ${fill ? "fill-current" : ""}`} strokeWidth={1.6} />
                        </span>
                      )}
                      {n.data?.actorName && (
                        <span className={`apx-tile absolute -bottom-1 -end-1 h-6 w-6 rounded-full ring-2 ring-surface ${cls}`}>
                          <Icon aria-hidden="true" className={`h-3 w-3 ${fill ? "fill-current" : ""}`} />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[0.94rem] leading-snug text-text">
                        {info.actor && <span className="me-1 font-bold">{info.actor}</span>}
                        <span>{info.action}</span>
                      </p>
                      {info.preview && (
                        <p className="mt-0.5 line-clamp-1 text-[0.85rem] text-text-muted">{info.preview}</p>
                      )}
                      <p className="mt-1 text-xs text-text-muted">{dateLabel}</p>
                    </div>

                    {isUnread && (
                      <span aria-label={t("notif.center.unread")} className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                    )}
                  </div>
                );

                return (
                  <li key={n.id} data-testid="notification">
                    {href ? (
                      <Link
                        href={href}
                        onClick={() => { if (isUnread) void markOneRead(n.id); }}
                        className="block"
                      >
                        {rowContent}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { if (isUnread) void markOneRead(n.id); }}
                        className="block w-full text-left"
                      >
                        {rowContent}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <section aria-label={t("notif.prefs")} className="space-y-4">
          <p className="text-xs text-text-muted">
            {t("notif.center.prefsIntro")}
          </p>
          {msg && <p role="status" className="text-xs font-medium text-success">{msg}</p>}

          {!prefs ? (
            <p role="status" className="text-sm text-text-muted">{t("mod.loading")}</p>
          ) : (
            <div className="overflow-hidden rounded-lg bg-surface shadow-sm">
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-border bg-bg px-5 py-3 text-xs font-bold uppercase tracking-wide text-text-muted">
                <span>{t("notif.center.col.type")}</span>
                <span className="w-14 text-center">{t("notif.center.col.inApp")}</span>
                <span className="w-14 text-center">{t("notif.center.col.email")}</span>
              </div>
              <ul className="divide-y divide-border">
                {groupPrefs(relevantPrefs).map(([type, rows]) => (
                  <li key={type} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-5 py-4">
                    <span className="text-sm font-medium text-text">{typeLabel(type, t)}</span>
                    {rows.map((p) => (
                      <label key={p.channel} className="flex w-14 cursor-pointer justify-center">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary"
                          checked={p.enabled}
                          disabled={p.mandatory}
                          onChange={(e) => toggle(p, e.target.checked)}
                        />
                        <span className="sr-only">{typeLabel(type, t)}: {t(`notif.col.${p.channel}` as MessageKey)}</span>
                      </label>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
