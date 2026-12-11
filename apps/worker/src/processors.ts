import { DelayedError, type Job } from "bullmq";
import { Breaker, DailyCap, RedisDailyCap, DEFAULT_GEMINI_MODEL, geminiSummaryCall, summaryEnabled, summaryJobSchemas, QUEUES, cloudinaryConfigFromEnv, createCloudinaryStore, createMailProvider, createS3Store, routePublicBucket, loadEnv, mediaBuckets, mediaJobSchema, moderationJobSchema, type QueueName } from "@rp/core";
import { prisma } from "@rp/db";
import { assertNoAutoVerify, parseOrderRefKeys, systemClock } from "@rp/core";
import { sendReviewRequestEmail } from "./seller-growth";
import { sendAccountExistsEmail, sendNoticeEmail, sendPasswordResetEmail, sendSecurityAlertEmail, sendNotificationEmail, type SecurityAlertDb, sendClaimBusinessEmail, type ClaimEmailDeps, sendSellerInvitationEmail, sendVerificationEmail, type EmailDb, type EmailDbInvitations } from "./email";
import { reminderDelayMs, sendTransferCancelLinks, type TransferNotifyDb } from "./ownership-transfer-email";
import { markMediaFailed, processMedia, type MediaDb } from "./media";
import { createClamd } from "./media/clamd";
import { defaultVerifier } from "./media/verify";
import { demoteMedia, promoteMedia, type PublishDb, type CdnPurger } from "./media/publish";
import { assessProof, finalizeProof, processProofFile, purgeProofFiles, sendProofNotice, type AssessDeps, type ProofDeps } from "./proofs";
import { createOcrRedactor } from "./proof-redactor";
import { geminiProofExtractor } from "./proof-extractor";
import { applyClaimObservation, prepareClaimCheck, type CheckStore, type EgressResult } from "./verification/checks";
import { sendClaimNotice, type NotifyDb } from "./verification/notify";
import type { WorkerDb } from "./moderation";
import { liveProviderCall, processAssessJob } from "./moderation/live";
import { handleNotificationRequested, prismaNotificationPorts } from "./notifications";
import { prismaNearDuplicateIndex, prismaBurstPort, runNightlyDecay, runProductBursts, runTrustRecompute, subjectKeyForTarget, sweepVoteAnomalies } from "./trust/jobs";
import { prismaSignalStore } from "./trust/prisma-ports";
import { runM8Job } from "./m8-jobs";
import { runSummaryJob, scheduleSummary, type SummaryJobDeps } from "./summary/generate";

export type Processor = (job: Job, token?: string) => Promise<void>;

let providerCall: ReturnType<typeof liveProviderCall> | undefined;
/** SEC-M6-02: createModerationProvider (inside liveProviderCall) refuses mock/unset when NODE_ENV=production. */
const getProviderCall = () => (providerCall ??= liveProviderCall({ MODERATION_PROVIDER: process.env.MODERATION_PROVIDER, MODERATION_API_KEY: process.env.MODERATION_API_KEY, MODERATION_MODEL: process.env.MODERATION_MODEL, NODE_ENV: process.env.NODE_ENV }));
/** V3-06: separate breaker and daily cap from moderation (summaries can never use moderation capacity). Key from env only; never logged. */
let summaryGen: SummaryJobDeps["gen"] | undefined;
/** SEC-V3-03: shared Redis for the summary daily cap (set at worker startup); without it the per-process cap is used (tests/dev). */
let summaryCapRedis: ConstructorParameters<typeof RedisDailyCap>[0] | undefined;
export const setSummaryCapRedis = (r: NonNullable<typeof summaryCapRedis>) => { summaryCapRedis = r; };
export const getSummaryDeps = (): SummaryJobDeps => {
  const model = process.env.SUMMARY_MODEL || process.env.MODERATION_MODEL || DEFAULT_GEMINI_MODEL;
  const key = process.env.SUMMARY_API_KEY || process.env.MODERATION_API_KEY;
  if (!summaryGen && key && process.env.MODERATION_PROVIDER === "gemini") {
    const cap = Number(process.env.SUMMARY_DAILY_CAP) > 0 ? Number(process.env.SUMMARY_DAILY_CAP) : 500;
    summaryGen = { call: geminiSummaryCall(key, model), moderationCall: getProviderCall(), breaker: new Breaker(systemClock, { windowSize: 10, failureRatio: 0.5, openSeconds: 300 }), cap: summaryCapRedis ? new RedisDailyCap(summaryCapRedis, systemClock, cap) : new DailyCap(systemClock, cap) };
  }
  return { db: prisma, clock: systemClock, enabled: summaryEnabled(process.env), gen: summaryGen, model, enqueue: (n, d, o) => getSummaryQueue().add(n, d, o) };
};
let summaryQueue: { add(name: string, data: unknown, opts?: Record<string, unknown>): Promise<unknown> } | undefined;
export const setSummaryQueue = (q: NonNullable<typeof summaryQueue>) => { summaryQueue = q; };
const getSummaryQueue = () => { if (!summaryQueue) throw new Error("summary queue not configured"); return summaryQueue; };

let storage: { store: ReturnType<typeof createS3Store>; buckets: ReturnType<typeof mediaBuckets> } | undefined;
export const getMediaDeps = () => {
  if (!storage) {
    const env = loadEnv(); // storage credentials come from env only
    const s3 = createS3Store(env);
    const cld = cloudinaryConfigFromEnv(); // MEDIA_PUBLIC_STORE=cloudinary: approved public media lives on Cloudinary's CDN
    storage = { store: cld ? routePublicBucket(s3, env.S3_BUCKET_PUBLIC, createCloudinaryStore(cld, systemClock)) : s3, buckets: mediaBuckets(env) };
  }
  return { db: prisma as unknown as MediaDb, ...storage, scanner: getScanner(), verifier: defaultVerifier(process.env.MEDIA_EXIFTOOL_REQUIRED === "true"), alert: securityAlert, signals: { store: prismaSignalStore(prisma), recompute: (k: string) => runTrustRecompute(prisma, systemClock, k) } };
};
let scanner: ReturnType<typeof createClamd> | undefined;
export const getScanner = () => (scanner ??= createClamd({ host: process.env.CLAMD_HOST ?? "127.0.0.1", port: Number(process.env.CLAMD_PORT ?? 3310) }));
/** security-channel alert: structured log line the platform's log shipper routes; never carries file content or user data. */
export const securityAlert = (kind: string, detail: Record<string, unknown>) => console.error(JSON.stringify({ msg: "security.alert", channel: "security-channel", kind, ...detail }));
// CDN purge is wired by DevOps (CDN_PURGE_TOKEN); until configured it logs the URLs so a demote never silently skips the purge.
const logPurger: CdnPurger = { purgeUrls: async (urls) => { console.log(JSON.stringify({ msg: "cdn.purge", count: urls.length })); } };
export const getPublishDeps = () => {
  const m = getMediaDeps();
  const env = loadEnv();
  return { db: prisma as unknown as PublishDb, store: m.store, buckets: { private: m.buckets.private, public: env.S3_BUCKET_PUBLIC }, cdn: logPurger, publicBaseUrl: process.env.MEDIA_PUBLIC_BASE_URL ?? "", alert: securityAlert };
};
export { markMediaFailed };

/** ADR-0008: the label is only ever set by a staff decision. Refuse to start with the reserved auto-verify switch on (C-3). */
assertNoAutoVerify();
const orderRefKeys = () => parseOrderRefKeys(process.env.ORDER_REF_HMAC_KEYS);
const ocrRedactor = createOcrRedactor();
export const getProofDeps = (): ProofDeps => {
  const m = getMediaDeps();
  return { db: prisma, store: m.store, buckets: m.buckets, redactor: ocrRedactor, scanner: getScanner(), keys: orderRefKeys() };
};
let proofCapRedis: ConstructorParameters<typeof RedisDailyCap>[0] | undefined;
let proofDailyCap: DailyCap | RedisDailyCap | undefined;
export const setProofCapRedis = (r: NonNullable<typeof proofCapRedis>) => { proofCapRedis = r; proofDailyCap = undefined; };
const getProofDailyCap = () => {
  if (!proofDailyCap) {
    const cap = Number(process.env.PROOF_AI_DAILY_BUDGET) > 0 ? Number(process.env.PROOF_AI_DAILY_BUDGET) : 500;
    proofDailyCap = proofCapRedis ? new RedisDailyCap(proofCapRedis, systemClock, cap) : new DailyCap(systemClock, cap);
  }
  return proofDailyCap;
};
// F4: wire Gemini ProofExtractor + PROOF_AI_DAILY_BUDGET when configured; otherwise proofs reach the queue with AI_SKIPPED (never auto-decided).
export const getAssessDeps = (): AssessDeps => {
  const m = getMediaDeps();
  const key = process.env.PROOF_AI_API_KEY || process.env.MODERATION_API_KEY;
  const model = process.env.PROOF_AI_MODEL || process.env.MODERATION_MODEL || DEFAULT_GEMINI_MODEL;
  const extractor = key && process.env.MODERATION_PROVIDER === "gemini" ? geminiProofExtractor(key, model) : null;
  const cap = getProofDailyCap();
  return { db: prisma, store: m.store, buckets: m.buckets, extractor, takeBudget: async () => Promise.resolve(cap.take()), keys: orderRefKeys() };
};
let mailer: ReturnType<typeof createMailProvider> | undefined;
const getMail = () => (mailer ??= createMailProvider());
export type { WorkerDb };

/**
 * Moderation: AI-first (ADR-0005). Throws on provider failure so BullMQ retries; after the last retry
 * main.ts dead-letters the job and escalates the review to a human. Never auto-approves on error.
 * Media: validate by content, strip EXIF, build variants, READY/FAILED (media.ts).
 */
export const processors: Partial<Record<QueueName, Processor>> = {
  [QUEUES.moderation]: async (job, token) => {
    const p = moderationJobSchema.parse(job.data);
    // M6 pipeline (runAssess): ensure case -> M7 routing -> media wait -> rules -> provider -> classify -> transition. Never the legacy path.
    const outcome = await processAssessJob({ db: prisma, call: getProviderCall(), burst: prismaBurstPort(prisma), dup: { index: prismaNearDuplicateIndex(prisma) } }, p);
    if (outcome.status === "delay") {
      await job.moveToDelayed(systemClock.now().getTime() + outcome.delayMs, token); // media still processing: poll again, no attempt consumed
      throw new DelayedError();
    }
    console.log(JSON.stringify({ msg: "moderation.done", jobId: job.id, subject: p.subjectType, id: p.subjectId, outcome }));
  },
  [QUEUES.media]: async (job) => {
    if (job.name.startsWith("proof.")) {
      const d = getProofDeps();
      const data = (job.data ?? {}) as { fileId?: string; proofId?: string; rule?: string };
      let outcome = "SKIPPED";
      if (job.name === "proof.file_uploaded" && data.fileId) outcome = await processProofFile(d, data.fileId);
      else if (job.name === "proof.submitted" && data.proofId) outcome = await finalizeProof(d.db, data.proofId, systemClock.now());
      else if (job.name === "proof.purge_requested" && data.proofId) outcome = await purgeProofFiles(d, data.proofId, "PROOF_ORIGINAL");
      console.log(JSON.stringify({ msg: "proof.media.done", jobId: job.id, type: job.name, outcome })); // ids and outcome only
      return;
    }
    if (job.name === "media.promote_requested" || job.name === "media.demote_requested") {
      const x = (job.data ?? {}) as { assetId?: string; caseId?: string; reason?: string };
      const r = !x.assetId ? "SKIPPED" : job.name === "media.promote_requested" ? (x.caseId ? await promoteMedia(getPublishDeps(), x.assetId, x.caseId) : "SKIPPED") : await demoteMedia(getPublishDeps(), x.assetId, x.reason ?? "UNSPECIFIED");
      console.log(JSON.stringify({ msg: "media.publish.done", jobId: job.id, type: job.name, outcome: r }));
      return;
    }
    const p = mediaJobSchema.parse(job.data);
    const outcome = await processMedia(getMediaDeps(), p.assetId, { expectedSha256: p.sha256 });
    console.log(JSON.stringify({ msg: "media.done", jobId: job.id, assetId: p.assetId, outcome }));
  },
  [QUEUES.notifications]: async (job) => {
    const d = { db: prisma as unknown as EmailDb & EmailDbInvitations, mail: getMail() };
    const key = String(job.id);
    const data = (job.data ?? {}) as { tokenId?: string; userId?: string; invitationId?: string };
    let outcome = "SKIPPED";
    if (["proof.decided", "proof.expired", "review.removed", "review.verified_label_revoked"].includes(job.name)) {
      const n = (job.data ?? {}) as { proofId?: string; reviewId?: string; outcome?: string; enforcementId?: string; caseId?: string };
      const entityId = n.proofId ?? n.reviewId ?? "";
      if (entityId) outcome = await sendProofNotice({ db: prisma, mail: getMail() }, job.name, entityId, n, key);
      console.log(JSON.stringify({ msg: "notification.done", jobId: job.id, type: job.name, outcome }));
      return;
    }
    if (job.name === "security.alert") { // SEC-M6-08: real sink for break-glass and other security alerts (kind + ids only)
      const kind = String(((job.data ?? {}) as { kind?: string }).kind ?? "unknown").slice(0, 64);
      securityAlert(kind, { jobId: job.id });
      const to = process.env.SECURITY_ALERT_EMAIL;
      // Queue alerts carry a counts-and-ages summary (no content); other kinds keep the fixed text.
      const summary = kind === "queues_waiting" && typeof (job.data as { summary?: unknown } | undefined)?.summary === "string" ? String((job.data as { summary: string }).summary).slice(0, 500) : null;
      if (to) await getMail().send({ to, subject: summary ? "[staff] Items waiting for moderation" : `[security] ${kind}`, text: summary ? `Waiting 24 hours or more: ${summary}. Open the admin dashboard to review them.` : `Security alert ${kind}. Open the staff console audit log for details.` } as never, { idempotencyKey: key });
      return;
    }
    if (job.name === "notification.requested") {
      const ports = prismaNotificationPorts(prisma, (n, d, o) => getNotificationsQueue().add(n, d, o));
      outcome = await handleNotificationRequested(prisma, ports, systemClock, key, (job.data ?? {}) as Record<string, string>);
    } else if (job.name === "notification.email") {
      outcome = await sendNotificationEmail({ db: prisma as unknown as SecurityAlertDb, mail: getMail() }, (job.data ?? {}) as { userId?: string; type?: string }, key);
    } else if (job.name === "auth.security_alert") outcome = await sendSecurityAlertEmail({ db: prisma as unknown as SecurityAlertDb, mail: getMail() }, (job.data ?? {}) as { userId?: string; kind?: string; remaining?: number }, key); // SEC-M3B-01
    else if (job.name === "user.email_verification_requested" && data.tokenId) outcome = await sendVerificationEmail(d, data.tokenId, key);
    else if (job.name === "user.password_reset_requested" && data.tokenId) outcome = await sendPasswordResetEmail(d, data.tokenId, key);
    else if ((job.name === "notice.received" || job.name === "notice.decided") && (data as { noticeId?: string }).noticeId) {
      outcome = await sendNoticeEmail(d, String((data as { noticeId?: string }).noticeId), job.name === "notice.received" ? "received" : "decided", key);
    }
    else if (job.name === "user.registration_conflict" && data.userId) outcome = await sendAccountExistsEmail(d, data.userId, key);
    else if (job.name === "seller.invitation_created" && data.invitationId) outcome = await sendSellerInvitationEmail(d, data.invitationId, key);
    else if (job.name === "seller.review_request_created" && (data as { requestId?: string }).requestId) outcome = await sendReviewRequestEmail({ db: prisma, mail: getMail(), now: systemClock.now() }, String((data as { requestId?: string }).requestId), key);
    else if (job.name === "claim.business_email_token_requested" && data.tokenId) outcome = await sendClaimBusinessEmail(d as unknown as ClaimEmailDeps, data.tokenId, key);
    else if (job.name === "seller.ownership_transfer_requested" || job.name === "seller.ownership_transfer_reminder") {
      const transferId = String((data as { transferId?: string }).transferId ?? (job.data as { aggregateId?: string } | undefined)?.aggregateId ?? "");
      const requested = job.name === "seller.ownership_transfer_requested";
      if (transferId) {
        const r = await sendTransferCancelLinks({ db: prisma as unknown as TransferNotifyDb, mail: getMail() }, transferId, requested ? "REQUESTED" : "REMINDER", key);
        outcome = r.outcome;
        // T - 24 h reminder (SEL-024). The deterministic job id makes a retried or duplicate request schedule it once.
        const delay = requested && r.executeAfter ? reminderDelayMs(r.executeAfter, systemClock.now()) : null;
        if (delay !== null) await getNotificationsQueue().add("seller.ownership_transfer_reminder", { transferId }, { jobId: `otx__${transferId}__REMINDER`, delay });
      }
    } else if (job.name.startsWith("claim.") || job.name === "seller.downgraded") {
      const id = (job.name === "seller.downgraded" ? (data as { sellerId?: string }).sellerId : (data as { claimId?: string }).claimId) ?? "";
      if (id) outcome = await sendClaimNotice({ db: prisma as unknown as NotifyDb, mail: getMail() }, job.name, id, key);
    }
    console.log(JSON.stringify({ msg: "notification.done", jobId: job.id, type: job.name, outcome })); // never the address, token or URL
  },
  // V3-06: AI review summaries. Payloads are ids only; the feature flag AI_REVIEW_SUMMARY_ENABLED short-circuits both steps.
  [QUEUES.aiSummary]: async (job) => {
    let outcome: string = "SKIPPED";
    if (job.name === "review.summary_requested") outcome = await scheduleSummary(getSummaryDeps(), summaryJobSchemas["review.summary_requested"].parse(job.data).reviewId);
    else if (job.name === "summary.generate") { const p = summaryJobSchemas["summary.generate"].parse(job.data); outcome = await runSummaryJob(getSummaryDeps(), p.productId, p.language); }
    console.log(JSON.stringify({ msg: "summary.job.done", jobId: job.id, type: job.name, outcome }));
  },
  // M8 (spec 25.2): retention, erasure, ledger replay, key rotation, audit export. Payloads are ids/dates only.
  [QUEUES.maintenance]: async (job) => {
    const r = await runM8Job(job.name, (job.data ?? {}) as Record<string, unknown>);
    console.log(JSON.stringify({ msg: "m8.job.done", jobId: job.id, type: job.name, result: r === null || typeof r !== "object" ? r : "ok" }));
  },
  // M7 trust (SEC-M7-01): recompute on signal, nightly decay, burst exclusion, vote-ring freeze.
  [QUEUES.trust]: async (job) => {
    const d = (job.data ?? {}) as { subjectKey?: string; targetType?: string; targetId?: string };
    let result: unknown = "SKIPPED";
    if (job.name === "trust.recompute" && d.subjectKey) result = await runTrustRecompute(prisma, systemClock, d.subjectKey);
    else if (job.name === "trust.signal") { const k = await subjectKeyForTarget(prisma, d); if (k) result = await runTrustRecompute(prisma, systemClock, k); }
    else if (job.name === "trust.nightly-decay") result = (await runNightlyDecay(prisma, systemClock)).length;
    else if (job.name === "trust.product-burst") result = await runProductBursts(prisma, systemClock);
    else if (job.name === "trust.vote-freeze") result = await sweepVoteAnomalies(prisma, systemClock);
    console.log(JSON.stringify({ msg: "trust.job.done", jobId: job.id, type: job.name, result: typeof result === "object" ? "ok" : result }));
  },
  // T-01 / ADR-0015: the core worker never touches the network for verification. Intake prepares the request for the isolated
  // egress group (`verification-egress`); the observation comes back on `verification-result` and is persisted here.
  [QUEUES.verification]: async (job) => {
    if (job.name === "proof.files_ready") {
      const proofId = String(((job.data ?? {}) as { proofId?: string }).proofId ?? "");
      if (proofId) console.log(JSON.stringify({ msg: "proof.assess.done", jobId: job.id, proofId, outcome: await assessProof(getAssessDeps(), proofId) }));
      return;
    }
    const claimId = String(((job.data ?? {}) as { claimId?: string }).claimId ?? "");
    if (!claimId) return;
    const req = await prepareClaimCheck(prisma as unknown as CheckStore, claimId);
    if (!req) { console.log(JSON.stringify({ msg: "claim.check.skipped", jobId: job.id, claimId })); return; }
    await getEgressQueue().add("verification.egress", req, { jobId: `egress__${job.id}`, attempts: 3, backoff: { type: "exponential", delay: 10_000 } });
  },
  [QUEUES.verificationResult]: async (job) => {
    const r = (job.data ?? {}) as Partial<EgressResult>;
    if (!r.claimId || !Array.isArray(r.observed)) return;
    const outcome = await applyClaimObservation(prisma as unknown as CheckStore, r.claimId, { observed: r.observed.filter((x) => typeof x === "string").slice(0, 5), error: r.error ?? null, ...(r.proofHost ? { proofHost: r.proofHost } : {}) });
    console.log(JSON.stringify({ msg: "claim.check.done", jobId: job.id, claimId: r.claimId, outcome })); // never domains' bodies or tokens
  },
};

let notificationsQueue: { add(name: string, data: unknown, opts?: Record<string, unknown>): Promise<unknown> } | undefined;
export const setNotificationsQueue = (q: NonNullable<typeof notificationsQueue>) => { notificationsQueue = q; };
const getNotificationsQueue = () => { if (!notificationsQueue) throw new Error("notifications queue not configured"); return notificationsQueue; };

// Set by main.ts: enqueues to the egress queue (the only verification-network path).
let egressQueue: { add(name: string, data: unknown, opts?: Record<string, unknown>): Promise<unknown> } | undefined;
export const setEgressQueue = (q: NonNullable<typeof egressQueue>) => { egressQueue = q; };
const getEgressQueue = () => { if (!egressQueue) throw new Error("egress queue not configured"); return egressQueue; };
