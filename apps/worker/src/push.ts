/* eslint-disable @typescript-eslint/no-explicit-any */
import { createSign } from "node:crypto";

/**
 * T40: mobile push over FCM HTTP v1. A sweep picks notifications not yet pushed, sends one message per device token
 * and marks them pushed. Message text is short and generic (no content from other users); the app opens the
 * notification by its `notificationId` / entity. Disabled when FCM_* env is missing.
 */

export type PushMessage = { token: string; title: string; body: string; data: Record<string, string> };
export type PushResult = "SENT" | "INVALID_TOKEN" | "FAILED";
export type PushSender = { send(m: PushMessage): Promise<PushResult> };

type Text = { title: string; body: string };
const EN: Record<string, Text> = {
  NEW_FOLLOWER: { title: "New follower", body: "Someone started following you." },
  POST_LIKED: { title: "New like", body: "Someone liked your post." },
  POST_COMMENTED: { title: "New comment", body: "Someone commented on your post." },
  REVIEW_PUBLISHED: { title: "Review published", body: "Your review is now live." },
  REVIEW_VOTED_HELPFUL: { title: "Helpful review", body: "People found your review helpful." },
  SELLER_REPLIED: { title: "Seller replied", body: "A business replied to your review." },
  QUESTION_ASKED: { title: "New question", body: "Someone asked a question about a product." },
  QUESTION_ANSWERED: { title: "New answer", body: "Your question has an answer." },
  SELLER_NEW_REVIEW: { title: "New review", body: "A customer reviewed one of your products. Tap to reply." },
  APPEAL_DECIDED: { title: "Appeal decided", body: "There is a decision on your appeal." },
  SECURITY_ALERT: { title: "Security alert", body: "Check recent activity on your account." },
};
const UR: Record<string, Text> = {
  NEW_FOLLOWER: { title: "نیا فالوور", body: "کسی نے آپ کو فالو کیا۔" },
  POST_LIKED: { title: "نیا لائک", body: "کسی نے آپ کی پوسٹ پسند کی۔" },
  POST_COMMENTED: { title: "نیا کمنٹ", body: "کسی نے آپ کی پوسٹ پر کمنٹ کیا۔" },
  REVIEW_PUBLISHED: { title: "ریویو شائع ہو گیا", body: "آپ کا ریویو اب لائیو ہے۔" },
  REVIEW_VOTED_HELPFUL: { title: "مفید ریویو", body: "لوگوں نے آپ کا ریویو مفید پایا۔" },
  SELLER_REPLIED: { title: "سیلر کا جواب", body: "ایک کاروبار نے آپ کے ریویو کا جواب دیا۔" },
  QUESTION_ASKED: { title: "نیا سوال", body: "کسی نے ایک پروڈکٹ کے بارے میں سوال پوچھا۔" },
  QUESTION_ANSWERED: { title: "نیا جواب", body: "آپ کے سوال کا جواب آ گیا۔" },
  SELLER_NEW_REVIEW: { title: "نیا ریویو", body: "ایک کسٹمر نے آپ کی پروڈکٹ کا ریویو دیا۔ جواب دینے کے لیے کھولیں۔" },
  APPEAL_DECIDED: { title: "اپیل کا فیصلہ", body: "آپ کی اپیل پر فیصلہ ہو گیا۔" },
  SECURITY_ALERT: { title: "سیکیورٹی الرٹ", body: "اپنے اکاؤنٹ کی حالیہ سرگرمی دیکھیں۔" },
};
const FALLBACK: Record<"en" | "ur", Text> = {
  en: { title: "Review Platform", body: "You have a new notification." },
  ur: { title: "Review Platform", body: "آپ کے لیے نئی اطلاع ہے۔" },
};

export function pushText(type: string, locale: string | null | undefined): Text {
  const ur = (locale ?? "").toLowerCase().startsWith("ur");
  return (ur ? UR : EN)[type] ?? FALLBACK[ur ? "ur" : "en"];
}

/** Admin broadcasts carry their own title/body (written by the admin, any language). */
export function announcementText(n: { type: string; data?: unknown }): Text | null {
  const d = n.data as { title?: unknown; body?: unknown } | null | undefined;
  if (n.type !== "SYSTEM_ANNOUNCEMENT" || typeof d?.title !== "string") return null;
  return { title: d.title.slice(0, 120), body: typeof d.body === "string" ? d.body.slice(0, 240) : "" };
}

/** Only notifications this fresh are pushed; older unpushed rows (worker was down) are marked and skipped. */
export const PUSH_MAX_AGE_MS = 15 * 60_000;
const BATCH = 200;

/** One sweep. Marks rows first-come so two workers never push the same row twice. */
export async function sweepPush(db: any, sender: PushSender, now: Date): Promise<{ sent: number; skipped: number; removedTokens: number }> {
  const fresh = new Date(now.getTime() - PUSH_MAX_AGE_MS);
  await db.notification.updateMany({ where: { pushedAt: null, createdAt: { lt: fresh } }, data: { pushedAt: now } });
  const rows: any[] = await db.notification.findMany({
    where: { pushedAt: null }, orderBy: { createdAt: "asc" }, take: BATCH,
    select: { id: true, recipientId: true, type: true, entityType: true, entityId: true, data: true },
  });
  let sent = 0, skipped = 0, removedTokens = 0;
  for (const n of rows) {
    const claimed = await db.notification.updateMany({ where: { id: n.id, pushedAt: null }, data: { pushedAt: now } });
    if (claimed.count !== 1) continue;
    const off = await db.notificationPreference.findFirst({ where: { userId: n.recipientId, type: n.type, channel: "IN_APP", enabled: false }, select: { userId: true } });
    const tokens: { token: string; locale: string | null }[] = off ? [] : await db.devicePushToken.findMany({ where: { userId: n.recipientId }, select: { token: true, locale: true } });
    if (!tokens.length) { skipped++; continue; }
    for (const t of tokens) {
      const text = announcementText(n) ?? pushText(n.type, t.locale);
      const r = await sender.send({
        token: t.token, ...text,
        data: { notificationId: n.id, type: n.type, ...(n.entityType ? { entityType: n.entityType } : {}), ...(n.entityId ? { entityId: n.entityId } : {}) },
      });
      if (r === "SENT") sent++;
      else if (r === "INVALID_TOKEN") { await db.devicePushToken.deleteMany({ where: { token: t.token } }); removedTokens++; }
    }
  }
  return { sent, skipped, removedTokens };
}

type FcmEnv = { FCM_PROJECT_ID?: string; FCM_CLIENT_EMAIL?: string; FCM_PRIVATE_KEY?: string };
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

/** Service-account JWT -> OAuth access token (cached until 5 min before expiry), then FCM v1 send. */
export function createFcmSender(env: FcmEnv, fetchFn: Fetch = fetch as unknown as Fetch, clock: () => number = Date.now): PushSender | null {
  const { FCM_PROJECT_ID: project, FCM_CLIENT_EMAIL: email } = env;
  const key = env.FCM_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!project || !email || !key) return null;
  let cached: { token: string; until: number } | null = null;

  async function accessToken() {
    if (cached && cached.until > clock()) return cached.token;
    const iat = Math.floor(clock() / 1000);
    const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = b64url(JSON.stringify({ iss: email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 }));
    const sig = createSign("RSA-SHA256").update(`${head}.${claims}`).sign(key!).toString("base64url");
    const res = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${head}.${claims}.${sig}`,
    });
    if (!res.ok) throw new Error(`fcm oauth ${res.status}`);
    const j = await res.json();
    cached = { token: String(j.access_token), until: clock() + (Number(j.expires_in ?? 3600) - 300) * 1000 };
    return cached.token;
  }

  return {
    async send(m) {
      try {
        const res = await fetchFn(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
          method: "POST", headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
          body: JSON.stringify({ message: { token: m.token, notification: { title: m.title, body: m.body }, data: m.data, android: { priority: "HIGH" } } }),
        });
        if (res.ok) return "SENT";
        if (res.status === 404 || res.status === 400) {
          const j = await res.json().catch(() => ({}));
          const code = JSON.stringify(j);
          if (code.includes("UNREGISTERED") || code.includes("INVALID_ARGUMENT")) return "INVALID_TOKEN";
        }
        return "FAILED";
      } catch {
        return "FAILED";
      }
    },
  };
}
