import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { hashIp, ipOf, limitNotice } from "@/server/ratelimit";
import { createNotice, noticeInput } from "@/server/social-moderation";
import { verifyTurnstile } from "@/server/turnstile";
import { optionalUserId } from "@/server/viewer";

export const runtime = "nodejs";

/**
 * DSA Art. 16 notice-and-action: anyone, signed in or not, can report illegal content on any page of the site.
 * Answers with a reference number (the confirmation of receipt). Name and email are optional and never logged or audited.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const ipHash = hashIp(ipOf(req));
    await limitNotice(ipHash);
    const input = noticeInput.parse(await readJson(req));
    await verifyTurnstile(input.captchaToken, ipOf(req));
    const appUrl = process.env.APP_URL || new URL(req.url).origin;
    return json(await createNotice(db, input, { appUrl, requestHost: new URL(req.url).host, reporterId: await optionalUserId(), ipHash }), 201);
  });
}
