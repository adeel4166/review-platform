import { z } from "zod";
import type { Db } from "./db";

/** T40: FCM registration tokens of the mobile app. */
export const deviceInput = z.object({
  token: z.string().trim().min(20).max(512).regex(/^[A-Za-z0-9_:\-.]+$/),
  platform: z.enum(["android"]),
  locale: z.string().trim().max(8).optional(),
}).strict();
export const deviceRemoveInput = z.object({ token: z.string().trim().min(1).max(512) }).strict();

/** At most this many devices per user; the oldest are dropped. */
export const MAX_DEVICES = 10;

type DeviceDb = Pick<Db, "devicePushToken">;

/** Registers (or moves) a token to the caller. A token seen on another account belongs to whoever signed in last on that phone. */
export async function registerDevice(db: DeviceDb, userId: string, input: z.infer<typeof deviceInput>, now: Date) {
  await db.devicePushToken.upsert({
    where: { token: input.token },
    create: { userId, token: input.token, platform: input.platform, locale: input.locale ?? null, lastSeenAt: now },
    update: { userId, platform: input.platform, locale: input.locale ?? null, lastSeenAt: now },
  });
  const extra = await db.devicePushToken.findMany({ where: { userId }, orderBy: { lastSeenAt: "desc" }, skip: MAX_DEVICES, select: { id: true } });
  if (extra.length) await db.devicePushToken.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
  return { ok: true as const };
}

/** Sign-out on the phone: forget the token, but only the caller's own. */
export async function unregisterDevice(db: DeviceDb, userId: string, token: string) {
  const r = await db.devicePushToken.deleteMany({ where: { userId, token } });
  return { removed: r.count };
}
