import type { Db } from "../db";

/** Reviews and seller replies that people reported and nobody has decided yet: the content plus why it was reported. */
export async function listReportedContent(db: Db) {
  const rows = await db.moderationCase.findMany({
    where: { trigger: "USER_REPORT", state: "NEEDS_HUMAN", status: { not: "RESOLVED" } },
    orderBy: [{ reportWeight: "desc" }, { createdAt: "asc" }],
    take: 50,
    select: {
      id: true, createdAt: true,
      review: { select: { rating: true, title: true, body: true, status: true, author: { select: { id: true, displayName: true, handle: true } }, product: { select: { name: true, slug: true } } } },
      sellerReply: { select: { body: true, status: true, author: { select: { id: true, displayName: true, handle: true } }, seller: { select: { id: true, name: true } } } },
      reports: { where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 20, select: { id: true, reason: true, details: true, createdAt: true } },
    },
  });
  return rows;
}
export type ReportedCase = Awaited<ReturnType<typeof listReportedContent>>[number];
