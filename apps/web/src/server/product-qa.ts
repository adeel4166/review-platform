import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "./db";
import { HttpError } from "./http";
import { notifyUser } from "./notifications";
import { assertAllowedText } from "./content-rules";
import { initialPostStatus } from "./social-moderation";

/**
 * Product questions & answers (Sprint 2). Moderation follows the photo-post rules (server/social-moderation.ts): authors with
 * LOW trust, or NEW trust and fewer than 3 approved Q&A items, wait for a moderator; everyone else is published at once and can
 * be reported. Answers from members of the business that sells the product are labelled "From the business"; members of a
 * VERIFIED business are published at once.
 */
export const questionInput = z.object({ body: z.string().trim().min(10, "Write your question (at least 10 characters)").max(500) }).strict();
export const answerInput = z.object({ body: z.string().trim().min(2, "Write your answer").max(1000) }).strict();

const PAGE = 20;
const authorSel = { select: { handle: true, displayName: true } } as const;

/** Published questions; with `viewerId`, also that viewer's own questions still waiting for approval (QA: they used to vanish). */
export async function listQuestions(db: Db, productId: string, viewerId?: string | null) {
  const [items, total] = await Promise.all([
    db.productQuestion.findMany({
      where: viewerId ? { productId, OR: [{ status: "PUBLISHED" as const }, { authorId: viewerId, status: "PENDING" as const }] } : { productId, status: "PUBLISHED" as const },
      orderBy: [{ answersCount: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      take: PAGE,
      select: {
        id: true, body: true, createdAt: true, answersCount: true, status: true, author: authorSel,
        answers: {
          where: { status: "PUBLISHED" },
          orderBy: [{ asSeller: "desc" }, { createdAt: "asc" }, { id: "asc" }],
          take: 10,
          select: { id: true, body: true, asSeller: true, createdAt: true, author: authorSel },
        },
      },
    }),
    db.productQuestion.count({ where: { productId, status: "PUBLISHED" } }),
  ]);
  return { items, total };
}

async function approvedQaCount(db: Db, userId: string) {
  const [q, a] = await Promise.all([
    db.productQuestion.count({ where: { authorId: userId, status: "PUBLISHED" } }),
    db.productAnswer.count({ where: { authorId: userId, status: "PUBLISHED" } }),
  ]);
  return q + a;
}

async function authorStatus(db: Db, userId: string): Promise<"PUBLISHED" | "PENDING"> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { trustBand: true } });
  return initialPostStatus({ trustBand: u?.trustBand ?? "NEW" }, await approvedQaCount(db, userId));
}

export async function askQuestion(db: Db, authorId: string, productId: string, input: z.infer<typeof questionInput>) {
  const product = await db.product.findFirst({ where: { id: productId, status: "ACTIVE" }, select: { id: true, slug: true, name: true, sellerId: true } });
  if (!product) throw new HttpError(404, "not_found", "Product not found");
  assertAllowedText(input.body);
  const status = await authorStatus(db, authorId);
  const q = await db.productQuestion.create({ data: { productId, authorId, body: input.body, status }, select: { id: true, status: true } });
  await db.auditLog.create({ data: { actorType: "USER", actorId: authorId, action: "question.created", entityType: "ProductQuestion", entityId: q.id, metadata: { status } } });
  if (status === "PUBLISHED") await notifySellerOfQuestion(db, product, q.id, authorId);
  return q;
}

/** Tells the business's team (owner, managers, responders) that a shopper asked something; best effort. */
export async function notifySellerOfQuestion(db: Db, product: { id: string; slug: string; name: string; sellerId: string | null }, questionId: string, askerId: string) {
  if (!product.sellerId) return;
  const members = await db.sellerMember.findMany({ where: { sellerId: product.sellerId }, select: { userId: true }, take: 10 });
  for (const m of members) {
    await notifyUser(db, {
      recipientId: m.userId, actorId: askerId, type: "QUESTION_ASKED", entityType: "ProductQA", entityId: questionId,
      groupKey: `qa:asked:${questionId}`, data: { productSlug: product.slug, preview: product.name.slice(0, 80) },
    }).catch(() => undefined);
  }
}

export async function answerQuestion(db: Db, authorId: string, productId: string, questionId: string, input: z.infer<typeof answerInput>) {
  const q = await db.productQuestion.findFirst({
    where: { id: questionId, productId, status: "PUBLISHED", product: { status: "ACTIVE" } },
    select: { id: true, authorId: true, product: { select: { slug: true, name: true, sellerId: true, seller: { select: { status: true } } } } },
  });
  if (!q) throw new HttpError(404, "not_found", "This question is no longer available");
  assertAllowedText(input.body);
  const member = q.product.sellerId
    ? await db.sellerMember.findFirst({ where: { sellerId: q.product.sellerId, userId: authorId }, select: { userId: true } })
    : null;
  const asSeller = !!member;
  const status = asSeller && q.product.seller?.status === "VERIFIED" ? "PUBLISHED" : await authorStatus(db, authorId);
  const a = await db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    const created = await tx.productAnswer.create({ data: { questionId, authorId, body: input.body, asSeller, status }, select: { id: true, status: true, asSeller: true } });
    await tx.productQuestion.update({ where: { id: questionId }, data: { answersCount: await tx.productAnswer.count({ where: { questionId, status: "PUBLISHED" } }) } });
    await tx.auditLog.create({ data: { actorType: "USER", actorId: authorId, action: "answer.created", entityType: "ProductAnswer", entityId: created.id, metadata: { status, asSeller } } });
    return created;
  });
  if (status === "PUBLISHED") await notifyAsker(db, q.authorId, authorId, questionId, q.product.slug, q.product.name);
  return a;
}

export async function notifyAsker(db: Db, askerId: string, answererId: string, questionId: string, productSlug: string, productName: string) {
  await notifyUser(db, {
    recipientId: askerId, actorId: answererId, type: "QUESTION_ANSWERED", entityType: "ProductQA", entityId: questionId,
    groupKey: `qa:answered:${questionId}`, data: { productSlug, preview: productName.slice(0, 80) },
  }, systemClock.now()).catch(() => undefined);
}
