import { decidesOwn } from "./coi";
import { z } from "zod";
import { REPORT_REASONS, cloudinaryDeliveryUrl, createModerationProvider, decideVerdict, isNewAccount, reportWeightFor, systemClock } from "@rp/core";
import { siteSettings } from "./admin/settings";
import type { Db } from "./db";
import { HttpError } from "./http";
import { notifyUser } from "./notifications";
import type { Actor } from "./session";
import { notifyAsker, notifySellerOfQuestion } from "./product-qa";

/**
 * Sprint 1 safety for photo posts, reels and their comments (DSA Art. 16/17, PECA):
 * - photo posts and reels go live at once; only LOW-trust authors and captions the AI moderation provider does not clear wait
 *   for a moderator (product Q&A keeps the stricter new-account rule below);
 * - anyone signed in can report a post or comment; enough weighted reports hide it until a moderator decides;
 * - anyone (also without an account) can send a notice about illegal content on any page;
 * - every removal tells the author why (statement of reasons) through a notification.
 */

/** Weighted open reports that hide a post/comment until a moderator looks at it (new accounts' reports weigh 0). */
export const AUTO_HIDE_WEIGHT = 3;
/** Posts a NEW-band author needs approved before later posts go live without waiting. */
export const TRUSTED_AFTER_APPROVED_POSTS = 3;

export type PostStatusDecision = "PUBLISHED" | "PENDING";

/** Pure rule (unit-tested): LOW trust always waits; NEW trust waits until a few posts were approved; everyone else goes live. */
export function initialPostStatus(author: { trustBand: string }, publishedPosts: number): PostStatusDecision {
  if (author.trustBand === "LOW") return "PENDING";
  if (author.trustBand === "NEW" && publishedPosts < TRUSTED_AFTER_APPROVED_POSTS) return "PENDING";
  return "PUBLISHED";
}

/** Photo posts and reels (owner decision, Dec 2026): no approval queue, except for LOW-trust authors. Reviews stay strict. */
export function initialSocialPostStatus(author: { trustBand: string }): PostStatusDecision {
  return author.trustBand === "LOW" ? "PENDING" : "PUBLISHED";
}

/**
 * Status for a new post: the social rule above, then (when a real AI moderation provider is configured) the caption is classified
 * and anything that is not a confident "clean" waits for a human. Provider errors never block a trusted author's post.
 */
export async function decideNewPostStatus(db: Db, authorId: string, caption: string): Promise<PostStatusDecision> {
  const author = await db.user.findUnique({ where: { id: authorId }, select: { trustBand: true } });
  // Admin switch (site settings): every new post waits for a moderator.
  if ((await siteSettings(db)).postsNeedApproval) return "PENDING";
  const base = initialSocialPostStatus({ trustBand: author?.trustBand ?? "NEW" });
  if (base === "PENDING" || caption.trim().length < 3) return base;
  const name = process.env.MODERATION_PROVIDER;
  if (!name || name === "mock" || !process.env.MODERATION_API_KEY) return base;
  try {
    const provider = createModerationProvider(process.env);
    const verdict = decideVerdict(await provider.assess({ title: "", body: caption.slice(0, 2_200), rating: 0 }));
    return verdict === "APPROVED" ? "PUBLISHED" : "PENDING";
  } catch {
    return base;
  }
}

export const socialReportInput = z.object({ reason: z.enum(REPORT_REASONS), details: z.string().trim().min(1).max(1000).optional() }).strict();

const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
export type ReportTarget = { postId: string } | { commentId: string } | { questionId: string } | { answerId: string };
type Kind = "post" | "comment" | "question" | "answer";
const ENTITY: Record<Kind, string> = { post: "SocialPost", comment: "SocialPostComment", question: "ProductQuestion", answer: "ProductAnswer" };

function kindOf(t: ReportTarget): { kind: Kind; id: string; where: Record<string, string> } {
  if ("postId" in t) return { kind: "post", id: t.postId, where: { postId: t.postId } };
  if ("commentId" in t) return { kind: "comment", id: t.commentId, where: { commentId: t.commentId } };
  if ("questionId" in t) return { kind: "question", id: t.questionId, where: { questionId: t.questionId } };
  return { kind: "answer", id: t.answerId, where: { answerId: t.answerId } };
}

/** The live (PUBLISHED) item and its author, or null. */
async function loadLive(db: Db, kind: Kind, id: string): Promise<{ id: string; authorId: string } | null> {
  const sel = { id: true, authorId: true } as const;
  switch (kind) {
    case "post": return db.socialPost.findFirst({ where: { id, status: "PUBLISHED" }, select: sel });
    case "comment": return db.socialPostComment.findFirst({ where: { id, status: "PUBLISHED", post: { status: "PUBLISHED" } }, select: sel });
    case "question": return db.productQuestion.findFirst({ where: { id, status: "PUBLISHED" }, select: sel });
    case "answer": return db.productAnswer.findFirst({ where: { id, status: "PUBLISHED", question: { status: "PUBLISHED" } }, select: sel });
  }
}

/** PUBLISHED -> HIDDEN while a moderator looks at it. Returns how many rows changed. */
async function hide(tx: Db, kind: Kind, id: string): Promise<number> {
  const w = { where: { id, status: "PUBLISHED" as const }, data: { status: "HIDDEN" as const } };
  switch (kind) {
    case "post": return (await tx.socialPost.updateMany(w)).count;
    case "comment": return (await tx.socialPostComment.updateMany(w)).count;
    case "question": return (await tx.productQuestion.updateMany(w)).count;
    case "answer": {
      const n = (await tx.productAnswer.updateMany(w)).count;
      if (n) await recountAnswers(tx, id);
      return n;
    }
  }
}

async function recountAnswers(tx: Db, answerId: string) {
  const a = await tx.productAnswer.findUnique({ where: { id: answerId }, select: { questionId: true } });
  if (a) await tx.productQuestion.update({ where: { id: a.questionId }, data: { answersCount: await tx.productAnswer.count({ where: { questionId: a.questionId, status: "PUBLISHED" } }) } });
}

/** A signed-in, verified user reports a post, comment, question or answer. Idempotent per reporter; enough weight hides it for review. */
export async function createSocialReport(
  db: Db,
  reporterId: string,
  target: ReportTarget,
  input: z.infer<typeof socialReportInput>,
  ctx: { ipHash?: string | null; charge?: () => Promise<void> } = {},
) {
  const now = systemClock.now();
  const { kind, id, where } = kindOf(target);
  const content = await loadLive(db, kind, id);
  if (!content) throw new HttpError(404, "not_found", "This content is no longer available");
  if (content.authorId === reporterId) throw new HttpError(403, "SELF_REPORT", "You cannot report your own content");
  const reporter = await db.user.findUnique({ where: { id: reporterId }, select: { emailVerifiedAt: true, createdAt: true, status: true } });
  if (!reporter?.emailVerifiedAt || reporter.status !== "ACTIVE") throw new HttpError(403, "EMAIL_NOT_VERIFIED", "Verify your email address first");

  if (await db.socialReport.findFirst({ where: { reporterId, ...where }, select: { id: true } })) return { status: "received" as const };
  await ctx.charge?.();
  const weight = reportWeightFor(isNewAccount(reporter.createdAt, now));
  try {
    await db.$transaction(async (t) => {
      const tx = t as unknown as Db;
      await tx.socialReport.create({ data: { reporterId, reason: input.reason, details: input.details ?? null, weight, ipHash: ctx.ipHash ?? null, ...where } });
      const open = await tx.socialReport.aggregate({ where: { ...where, status: "OPEN" }, _sum: { weight: true } });
      if ((open._sum.weight ?? 0) >= AUTO_HIDE_WEIGHT && (await hide(tx, kind, id))) {
        await tx.auditLog.create({ data: { actorType: "SYSTEM", action: `${kind}.auto_hidden`, entityType: ENTITY[kind], entityId: content.id, metadata: { weight: open._sum.weight ?? 0 } } });
      }
      await tx.auditLog.create({ data: { actorType: "USER", actorId: reporterId, action: "social_report.created", entityType: ENTITY[kind], entityId: content.id, metadata: { reason: input.reason } } });
    });
  } catch (e) {
    if (!isUnique(e)) throw e; // the same reporter raced themselves: already received
  }
  return { status: "received" as const };
}

/** DSA Art. 16 notice: anyone can tell us about illegal content on a page. Name/email are optional and only used to answer. */
export const noticeInput = z.object({
  url: z.string().trim().min(8).max(500),
  reason: z.enum(REPORT_REASONS),
  explanation: z.string().trim().min(20, "Explain why the content is illegal (at least 20 characters)").max(2000),
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(254).optional(),
  goodFaith: z.literal(true, { message: "Confirm the notice is accurate and made in good faith" }),
  captchaToken: z.string().max(2048).optional(),
}).strict();

/** Accepts only links to this site, and resolves /p/<id> links to the post so moderators see the content directly. */
export function resolveNoticeUrl(raw: string, appUrl: string, alsoHost?: string): { targetUrl: string; postId: string | null } {
  let u: URL;
  try {
    u = new URL(raw, appUrl);
  } catch {
    throw new HttpError(400, "invalid_url", "Enter the full link of the page");
  }
  const site = new URL(appUrl);
  // This site = APP_URL's host, or the host the form was served from (e.g. a local dev port that differs from APP_URL).
  if (u.host !== site.host && u.host !== alsoHost) throw new HttpError(400, "invalid_url", "Enter a link to a page on this site");
  const m = /^\/p\/([A-Za-z0-9_-]{1,64})\/?$/.exec(u.pathname);
  return { targetUrl: `${site.origin}${u.pathname}${u.search}`.slice(0, 500), postId: m ? m[1]! : null };
}

export async function createNotice(db: Db, input: z.infer<typeof noticeInput>, ctx: { appUrl: string; requestHost?: string; reporterId: string | null; ipHash: string | null }) {
  const { targetUrl, postId } = resolveNoticeUrl(input.url, ctx.appUrl, ctx.requestHost);
  const post = postId ? await db.socialPost.findUnique({ where: { id: postId }, select: { id: true } }) : null;
  const row = await db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    const created = await tx.socialReport.create({
    data: {
      reporterId: null, // notices are kept apart from the per-user report uniqueness; who sent it is in name/email only
      postId: post?.id ?? null,
      targetUrl,
      reason: input.reason,
      details: input.explanation,
      noticeName: input.name || null,
      noticeEmail: input.email || null,
      weight: 0,
      ipHash: ctx.ipHash,
    },
    select: { id: true, createdAt: true },
    });
    // Confirmation of receipt by email when the sender left an address (the worker reads the address from the row).
    if (input.email) await tx.outboxEvent.create({ data: { type: "notice.received", aggregateId: created.id, payload: { noticeId: created.id } } });
    return created;
  });
  await db.auditLog.create({ data: { actorType: ctx.reporterId ? "USER" : "SYSTEM", actorId: ctx.reporterId, action: "notice.received", entityType: "SocialReport", entityId: row.id, metadata: { reason: input.reason, hasContact: !!input.email } } });
  return { reference: row.id, receivedAt: row.createdAt.toISOString() };
}

/** Public URL of a post's photo/video (same rule as the feed); null for text-only experience posts. */
function postMediaUrl(key: string): string | null {
  if (!key) return null;
  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  return cloud ? cloudinaryDeliveryUrl(cloud, key) : `${(process.env.MEDIA_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "")}/${key}`;
}

/** Moderator queue: posts waiting for approval, hidden/reported posts and comments, and notices about other pages. */
export async function listSocialQueue(db: Db) {
  const qaSel = { id: true, body: true, createdAt: true, status: true, author: { select: { handle: true, trustBand: true } } } as const;
  const openReports = { where: { status: "OPEN" as const }, select: { reason: true, details: true, weight: true, createdAt: true }, take: 20 };
  const [pending, reportedPosts, reportedComments, notices, questions, answers] = await Promise.all([
    db.socialPost.findMany({
      where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 50,
      select: { id: true, kind: true, caption: true, mediaKey: true, createdAt: true, status: true, author: { select: { handle: true, trustBand: true, createdAt: true } } },
    }),
    db.socialPost.findMany({
      where: { status: { in: ["PUBLISHED", "HIDDEN"] }, reports: { some: { status: "OPEN" } } }, orderBy: { updatedAt: "asc" }, take: 50,
      select: {
        id: true, kind: true, caption: true, mediaKey: true, createdAt: true, status: true, author: { select: { handle: true, trustBand: true, createdAt: true } },
        reports: { where: { status: "OPEN" }, select: { reason: true, details: true, weight: true, createdAt: true }, take: 20 },
      },
    }),
    db.socialPostComment.findMany({
      where: { status: { in: ["PUBLISHED", "HIDDEN"] }, reports: { some: { status: "OPEN" } } }, orderBy: { createdAt: "asc" }, take: 50,
      select: {
        id: true, postId: true, body: true, createdAt: true, status: true, author: { select: { handle: true } },
        reports: { where: { status: "OPEN" }, select: { reason: true, details: true, weight: true, createdAt: true }, take: 20 },
      },
    }),
    db.socialReport.findMany({
      where: { status: "OPEN", reporterId: null, commentId: null, OR: [{ postId: null }, { post: { status: { notIn: ["PUBLISHED", "HIDDEN", "PENDING"] } } }] },
      orderBy: { createdAt: "asc" }, take: 50,
      select: { id: true, targetUrl: true, reason: true, details: true, createdAt: true, noticeEmail: true },
    }),
    // Q&A waiting for approval, or live/hidden with open reports.
    db.productQuestion.findMany({
      where: { OR: [{ status: "PENDING" }, { status: { in: ["PUBLISHED", "HIDDEN"] }, reports: { some: { status: "OPEN" } } }] },
      orderBy: { createdAt: "asc" }, take: 50,
      select: { ...qaSel, product: { select: { slug: true, name: true } }, reports: openReports },
    }),
    db.productAnswer.findMany({
      where: { OR: [{ status: "PENDING" }, { status: { in: ["PUBLISHED", "HIDDEN"] }, reports: { some: { status: "OPEN" } } }] },
      orderBy: { createdAt: "asc" }, take: 50,
      select: { ...qaSel, asSeller: true, question: { select: { body: true, product: { select: { slug: true, name: true } } } }, reports: openReports },
    }),
  ]);
  const withMedia = <T extends { mediaKey: string }>({ mediaKey, ...p }: T) => ({ ...p, mediaUrl: postMediaUrl(mediaKey) });
  return {
    pending: pending.map(withMedia),
    reportedPosts: reportedPosts.map(withMedia),
    reportedComments,
    // Moderators see whether they can answer the notifier, never the address itself in the list.
    notices: notices.map(({ noticeEmail, ...n }) => ({ ...n, canReply: !!noticeEmail })),
    qa: [
      ...questions.map((q) => ({ kind: "QUESTION" as const, id: q.id, body: q.body, createdAt: q.createdAt, status: q.status, author: q.author, product: q.product, context: null as string | null, asSeller: false, reports: q.reports })),
      ...answers.map((a) => ({ kind: "ANSWER" as const, id: a.id, body: a.body, createdAt: a.createdAt, status: a.status, author: a.author, product: a.question.product, context: a.question.body, asSeller: a.asSeller, reports: a.reports })),
    ].sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime()),
  };
}

export const socialDecisionInput = z.object({
  kind: z.enum(["POST", "COMMENT", "NOTICE", "QUESTION", "ANSWER"]),
  id: z.string().min(1).max(64),
  decision: z.enum(["KEEP", "REMOVE"]),
  reason: z.string().trim().max(500).optional(),
}).strict().refine((v) => v.decision === "KEEP" || (v.reason?.length ?? 0) >= 5, { message: "Write the reason the author will see (at least 5 characters)", path: ["reason"] });

/**
 * KEEP: the post/comment goes (back) live and its open reports close as NO_ACTION. REMOVE: it is removed, reports close as
 * ACTION_TAKEN and the author gets the reason (statement of reasons). Notices about other pages are closed with a note.
 */
export async function decideSocial(db: Db, actor: Actor, input: z.infer<typeof socialDecisionInput>) {
  const now = systemClock.now();
  const keep = input.decision === "KEEP";
  const reportStatus = keep ? "NO_ACTION" : "ACTION_TAKEN";
  const close = { status: reportStatus, resolvedAt: now, resolvedById: actor.id, resolutionNote: input.reason ?? null } as const;

  if (input.kind === "NOTICE") {
    await db.$transaction(async (t) => {
      const tx = t as unknown as Db;
      const res = await tx.socialReport.updateMany({ where: { id: input.id, status: "OPEN" }, data: close });
      if (res.count !== 1) throw new HttpError(409, "invalid_transition", "This notice was already handled");
      await tx.outboxEvent.create({ data: { type: "notice.decided", aggregateId: input.id, payload: { noticeId: input.id } } });
    });
    await db.auditLog.create({ data: { actorType: "STAFF", actorId: actor.id, action: keep ? "notice.no_action" : "notice.action_taken", entityType: "SocialReport", entityId: input.id, metadata: {} } });
    return { id: input.id, status: reportStatus };
  }

  if (input.kind === "QUESTION" || input.kind === "ANSWER") return decideQa(db, actor, input, keep, close, now);

  const isPost = input.kind === "POST";
  const row = isPost
    ? await db.socialPost.findFirst({ where: { id: input.id, status: { in: ["PENDING", "PUBLISHED", "HIDDEN"] } }, select: { id: true, authorId: true, status: true, kind: true, caption: true } })
    : await db.socialPostComment.findFirst({ where: { id: input.id, status: { in: ["PUBLISHED", "HIDDEN"] } }, select: { id: true, authorId: true, status: true, postId: true, body: true } });
  if (!row) throw new HttpError(404, "not_found", "This content was already decided or deleted");
  if (row.authorId === actor.id && !decidesOwn(actor)) throw new HttpError(403, "CONFLICT_OF_INTEREST", "Another moderator has to decide your own content");
  const to = keep ? "PUBLISHED" : "REMOVED";

  await db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    const res = isPost
      ? await tx.socialPost.updateMany({ where: { id: row.id, status: row.status }, data: { status: to } })
      : await tx.socialPostComment.updateMany({ where: { id: row.id, status: row.status }, data: { status: to } });
    if (res.count !== 1) throw new HttpError(409, "invalid_transition", "Another moderator already decided this");
    const target = isPost ? { postId: row.id } : { commentId: row.id };
    // Notices (public form, with an email) about this content get the decision by email (DSA Art. 16(5)).
    const notices = await tx.socialReport.findMany({ where: { ...target, status: "OPEN", noticeEmail: { not: null } }, select: { id: true } });
    await tx.socialReport.updateMany({ where: { ...target, status: "OPEN" }, data: close });
    for (const n of notices) await tx.outboxEvent.create({ data: { type: "notice.decided", aggregateId: n.id, payload: { noticeId: n.id } } });
    if (!isPost) {
      const postId = (row as { postId: string }).postId;
      const count = await tx.socialPostComment.count({ where: { postId, status: "PUBLISHED" } });
      await tx.socialPost.update({ where: { id: postId }, data: { commentsCount: count } });
    }
    await tx.auditLog.create({
      data: {
        actorType: "STAFF", actorId: actor.id, action: `${isPost ? "post" : "comment"}.${keep ? "approve" : "remove"}`,
        entityType: isPost ? "SocialPost" : "SocialPostComment", entityId: row.id, metadata: { from: row.status, to, ...(input.reason ? { reason: input.reason } : {}) },
      },
    });
  });

  // Statement of reasons (DSA Art. 17) / approval notice, after the decision is committed.
  const subject = isPost ? ((row as { kind: string }).kind === "REEL" ? "reel" : "post") : "comment";
  const preview = (isPost ? (row as { caption: string }).caption : (row as { body: string }).body).slice(0, 80);
  if (!keep) {
    await notifyUser(db, { recipientId: row.authorId, actorId: actor.id, type: "CONTENT_REMOVED", entityType: "SocialModeration", entityId: row.id, groupKey: `social:removed:${row.id}`, data: { subject, reason: input.reason ?? "", preview } }, now);
  } else if (row.status === "PENDING" || row.status === "HIDDEN") {
    await notifyUser(db, { recipientId: row.authorId, actorId: actor.id, type: "CONTENT_RESTORED", entityType: "SocialPost", entityId: isPost ? row.id : (row as { postId: string }).postId, groupKey: `social:live:${row.id}`, data: { subject, preview } }, now);
  }
  return { id: row.id, status: to };
}

type CloseData = { status: "NO_ACTION" | "ACTION_TAKEN"; resolvedAt: Date; resolvedById: string; resolutionNote: string | null };

/** Same KEEP/REMOVE rules for product questions and answers, plus answer counts and the "answered"/"asked" notifications on approval. */
async function decideQa(db: Db, actor: Actor, input: z.infer<typeof socialDecisionInput>, keep: boolean, close: CloseData, now: Date) {
  const isQ = input.kind === "QUESTION";
  const live = ["PENDING", "PUBLISHED", "HIDDEN"] as ("PENDING" | "PUBLISHED" | "HIDDEN")[];
  const row = isQ
    ? await db.productQuestion.findFirst({ where: { id: input.id, status: { in: live } }, select: { id: true, authorId: true, status: true, body: true, product: { select: { id: true, slug: true, name: true, sellerId: true } } } })
    : await db.productAnswer.findFirst({ where: { id: input.id, status: { in: live } }, select: { id: true, authorId: true, status: true, body: true, questionId: true, question: { select: { authorId: true, product: { select: { slug: true, name: true } } } } } });
  if (!row) throw new HttpError(404, "not_found", "This content was already decided or deleted");
  if (row.authorId === actor.id && !decidesOwn(actor)) throw new HttpError(403, "CONFLICT_OF_INTEREST", "Another moderator has to decide your own content");
  const to = keep ? "PUBLISHED" : "REMOVED";
  const target = isQ ? { questionId: row.id } : { answerId: row.id };
  await db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    const res = isQ
      ? await tx.productQuestion.updateMany({ where: { id: row.id, status: row.status }, data: { status: to } })
      : await tx.productAnswer.updateMany({ where: { id: row.id, status: row.status }, data: { status: to } });
    if (res.count !== 1) throw new HttpError(409, "invalid_transition", "Another moderator already decided this");
    const notices = await tx.socialReport.findMany({ where: { ...target, status: "OPEN", noticeEmail: { not: null } }, select: { id: true } });
    await tx.socialReport.updateMany({ where: { ...target, status: "OPEN" }, data: close });
    for (const n of notices) await tx.outboxEvent.create({ data: { type: "notice.decided", aggregateId: n.id, payload: { noticeId: n.id } } });
    if (!isQ) await recountAnswers(tx, row.id);
    await tx.auditLog.create({
      data: {
        actorType: "STAFF", actorId: actor.id, action: `${isQ ? "question" : "answer"}.${keep ? "approve" : "remove"}`,
        entityType: isQ ? "ProductQuestion" : "ProductAnswer", entityId: row.id, metadata: { from: row.status, to, ...(input.reason ? { reason: input.reason } : {}) },
      },
    });
  });
  const subject = isQ ? "question" : "answer";
  const preview = row.body.slice(0, 80);
  if (!keep) {
    await notifyUser(db, { recipientId: row.authorId, actorId: actor.id, type: "CONTENT_REMOVED", entityType: "SocialModeration", entityId: row.id, groupKey: `social:removed:${row.id}`, data: { subject, reason: input.reason ?? "", preview } }, now);
  } else if (row.status === "PENDING" || row.status === "HIDDEN") {
    const slug = isQ ? (row as { product: { slug: string } }).product.slug : (row as { question: { product: { slug: string } } }).question.product.slug;
    await notifyUser(db, { recipientId: row.authorId, actorId: actor.id, type: "CONTENT_RESTORED", entityType: "ProductQA", entityId: row.id, groupKey: `social:live:${row.id}`, data: { subject, preview, productSlug: slug } }, now);
    // First time it goes live: the business hears about the question, the asker about the answer.
    if (row.status === "PENDING") {
      if (isQ) {
        const q = row as { id: string; authorId: string; product: { id: string; slug: string; name: string; sellerId: string | null } };
        await notifySellerOfQuestion(db, q.product, q.id, q.authorId);
      } else {
        const a = row as { authorId: string; questionId: string; question: { authorId: string; product: { slug: string; name: string } } };
        await notifyAsker(db, a.question.authorId, a.authorId, a.questionId, a.question.product.slug, a.question.product.name);
      }
    }
  }
  return { id: row.id, status: to };
}
