import { z } from "zod";
import type { Prisma } from "@rp/db";
import type { Actor } from "../session";

export const DAY_MS = 86_400_000;

/** Optional text filter from a query string or form: blank means "not set". */
export const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));
export const pageNo = z.coerce.number().int().min(1).max(1000).catch(1);

/** Staff audit row. Every admin-console mutation writes one (the audit page and team metrics read them back). */
export function staffAudit(actor: Actor, action: string, entityType: string, entityId: string, metadata?: Prisma.InputJsonValue) {
  return { actorType: "STAFF" as const, actorId: actor.id, action, entityType, entityId, ...(metadata === undefined ? {} : { metadata }) };
}

/** Age of the oldest item in hours (1 decimal), or null for an empty queue. */
export const ageHours = (oldest: Date | null | undefined, now: Date) => (oldest ? Math.round(((now.getTime() - oldest.getTime()) / 3_600_000) * 10) / 10 : null);
