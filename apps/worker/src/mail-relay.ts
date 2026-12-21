import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createMailProvider, systemClock } from "@rp/core";
import { prisma } from "@rp/db";

const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(rootEnv) && typeof process.loadEnvFile === "function") process.loadEnvFile(rootEnv);
import {
  sendAccountExistsEmail,
  sendClaimBusinessEmail,
  sendPasswordResetEmail,
  sendSecurityAlertEmail,
  sendSellerInvitationEmail,
  sendVerificationEmail,
  type ClaimEmailDeps,
  type EmailDb,
  type EmailDbInvitations,
  type SecurityAlertDb,
} from "./email";
import { sendReviewRequestEmail } from "./seller-growth";

/**
 * Standalone Nodemailer outbox relay (works directly against MySQL without requiring Redis/BullMQ).
 * Polls `outbox_events` for email confirmation / verification / security-alert events and sends via Nodemailer.
 */
const EMAIL_EVENT_TYPES = [
  "user.email_verification_requested",
  "user.password_reset_requested",
  "user.registration_conflict",
  "seller.invitation_created",
  "seller.review_request_created",
  "claim.business_email_token_requested",
  "auth.security_alert",
] as const;

const mail = createMailProvider();
const pollMs = Math.max(1000, Number(process.env.OUTBOX_POLL_INTERVAL_MS ?? 3000));

/** Failed sends per event. After MAX_TRIES an event is skipped (in this process), so a few broken ones cannot block newer mail. */
const MAX_TRIES = 3;
const failures = new Map<bigint, number>();
const givenUp = () => [...failures].filter(([, n]) => n >= MAX_TRIES).map(([id]) => id);

/** Host only: the URL form of SMTP_URL carries the password. */
function smtpHostForLog(env: { SMTP_HOST?: string; SMTP_URL?: string }): string {
  if (env.SMTP_HOST) return env.SMTP_HOST;
  if (!env.SMTP_URL) return "127.0.0.1:1025";
  try {
    return new URL(env.SMTP_URL).host;
  } catch {
    return "(unparsable SMTP_URL)";
  }
}

async function pollOnce() {
  const skip = givenUp();
  const events = await prisma.outboxEvent.findMany({
    where: { publishedAt: null, type: { in: [...EMAIL_EVENT_TYPES] }, ...(skip.length ? { id: { notIn: skip } } : {}) },
    orderBy: { id: "asc" },
    take: 20,
  });
  const deps = { db: prisma as unknown as EmailDb & EmailDbInvitations, mail };
  for (const ev of events) {
    const key = `mail-relay:${ev.id}`;
    const p = (ev.payload ?? {}) as { tokenId?: string; userId?: string; invitationId?: string; kind?: string; remaining?: number };
    try {
      let outcome = "SKIPPED";
      if (ev.type === "user.email_verification_requested" && p.tokenId) outcome = await sendVerificationEmail(deps, p.tokenId, key);
      else if (ev.type === "user.password_reset_requested" && p.tokenId) outcome = await sendPasswordResetEmail(deps, p.tokenId, key);
      else if (ev.type === "user.registration_conflict" && p.userId) outcome = await sendAccountExistsEmail(deps, p.userId, key);
      else if (ev.type === "seller.invitation_created" && p.invitationId) outcome = await sendSellerInvitationEmail(deps, p.invitationId, key);
      else if (ev.type === "seller.review_request_created" && (p as { requestId?: string }).requestId) outcome = await sendReviewRequestEmail({ db: prisma, mail, now: systemClock.now() }, String((p as { requestId?: string }).requestId), key);
      else if (ev.type === "claim.business_email_token_requested" && p.tokenId) outcome = await sendClaimBusinessEmail(deps as unknown as ClaimEmailDeps, p.tokenId, key);
      else if (ev.type === "auth.security_alert" && p.userId) outcome = await sendSecurityAlertEmail({ db: prisma as unknown as SecurityAlertDb, mail }, p, key);
      await prisma.outboxEvent.updateMany({ where: { id: ev.id, publishedAt: null }, data: { publishedAt: systemClock.now() } });
      console.log(JSON.stringify({ msg: "mail.relay.done", eventId: String(ev.id), type: ev.type, outcome }));
    } catch (e) {
      const tries = (failures.get(ev.id) ?? 0) + 1;
      failures.set(ev.id, tries);
      console.error(JSON.stringify({ msg: "mail.relay.error", eventId: String(ev.id), type: ev.type, tries, givenUp: tries >= MAX_TRIES, err: e instanceof Error ? e.message : String(e) }));
    }
  }
}

console.log(JSON.stringify({ msg: "mail.relay.started", pollMs, host: smtpHostForLog(process.env) }));
void pollOnce();
const timer = setInterval(() => { void pollOnce(); }, pollMs);
const stop = async () => { clearInterval(timer); await prisma.$disconnect(); process.exit(0); };
process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
