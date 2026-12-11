import nodemailer from "nodemailer";

/** Mail provider interface (ADR-0016 §3.5). Only the worker sends mail; the web app never holds SMTP credentials. */
export type MailTemplateId = "verify_account" | "account_exists" | "seller_invitation" | "claim_notice" | "ownership_transfer" | "claim_business_email" | "security_alert" | "password_reset" | "notice_received" | "notice_decided" | "review_request";

export interface RenderedMail { to: string; subject: string; text: string; html: string }

/** Headers on every automated message (m3b-spec, SEL-036): marks mail as machine-generated so auto-responders do not reply. */
export function buildMailHeaders(idempotencyKey: string): Record<string, string> {
  return { "Auto-Submitted": "auto-generated", "X-Idempotency-Key": idempotencyKey };
}

/** The exact message handed to the SMTP transport. */
export function buildMessage(from: string, mail: RenderedMail, idempotencyKey: string) {
  return { from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, headers: buildMailHeaders(idempotencyKey) };
}

export class MailTransientError extends Error {}

export interface MailProvider {
  /** Idempotent on idempotencyKey where the provider supports it. Throws MailTransientError to retry. */
  send(mail: RenderedMail, opts: { idempotencyKey: string }): Promise<{ providerMessageId: string }>;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** English-only templates (ADR-0009 key shape kept). `vars.url` must come from APP_URL, never the request Host. */
export function renderMail(template: MailTemplateId, to: string, vars: Record<string, string>): RenderedMail {
  const url = vars.url ?? "";
  switch (template) {
    case "review_request": {
      // Seller growth: a business asks a customer for an honest review. Neutral wording, every customer the same (no review gating).
      const seller = vars.seller ?? "A business", product = vars.product ?? "your purchase", name = vars.name ? ` ${vars.name}` : "";
      const reminder = vars.reminder === "1";
      const subject = reminder ? `Reminder: how was ${product}?` : `${seller} asks for your review of ${product}`;
      const lead = `${seller} would like your honest opinion of ${product}. Good or bad, every review helps other shoppers.`;
      return {
        to,
        subject,
        text: `Hi${name},\n\n${lead}\n\nWrite your review (link valid for 60 days):\n${url}\n\nYou got this email because ${seller} entered your address after a purchase. Review Platform publishes reviews independently; the business cannot edit or remove them.`,
        html: `<div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:1px solid #d5dae8;border-radius:12px;background:#ffffff;color:#151a2e"><h2 style="margin:0 0 12px;font-size:20px">${esc(reminder ? `How was ${product}?` : `Review ${product}`)}</h2><p style="margin:0 0 8px;line-height:1.5;color:#4b5470">Hi${esc(name)},</p><p style="margin:0 0 20px;line-height:1.5;color:#4b5470">${esc(lead)}</p><p style="margin:0 0 20px"><a href="${esc(url)}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#4f46e5;color:#ffffff;font-weight:600;text-decoration:none">Write a review</a></p><p style="margin:0;font-size:12px;color:#4b5470">You got this email because ${esc(seller)} entered your address after a purchase. Review Platform publishes reviews independently; the business cannot edit or remove them.</p></div>`,
      };
    }
    case "verify_account":
      return {
        to,
        subject: "Confirm your email address",
        text: `Confirm your email to finish setting up your account (link valid for 24 hours):\n\n${url}\n\nIf you did not sign up, ignore this message.`,
        html: `<div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:1px solid #d5dae8;border-radius:12px;background:#ffffff;color:#151a2e"><h2 style="margin:0 0 12px;font-size:20px">Confirm your email address</h2><p style="margin:0 0 20px;line-height:1.5;color:#4b5470">Click the button below to verify your email and finish setting up your Review Platform account. This link is valid for 24 hours.</p><p style="margin:0 0 20px"><a href="${esc(url)}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#4f46e5;color:#ffffff;font-weight:600;text-decoration:none">Confirm email</a></p><p style="margin:0;font-size:12px;color:#4b5470;word-break:break-all">Or copy this link: ${esc(url)}</p><p style="margin:16px 0 0;font-size:12px;color:#4b5470">If you did not sign up, you can safely ignore this message.</p></div>`,
      };
    case "password_reset":
      return {
        to,
        subject: "Reset your password",
        text: `Someone asked to reset the password for your account. If it was you, choose a new password here (link valid for 1 hour, single use):

${url}

If it was not you, ignore this message: your password stays the same.`,
        html: `<div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:1px solid #d5dae8;border-radius:12px;background:#ffffff;color:#151a2e"><h2 style="margin:0 0 12px;font-size:20px">Reset your password</h2><p style="margin:0 0 20px;line-height:1.5;color:#4b5470">Someone asked to reset the password for your Review Platform account. If it was you, choose a new password. This link works once and expires in 1 hour.</p><p style="margin:0 0 20px"><a href="${esc(url)}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#4f46e5;color:#ffffff;font-weight:600;text-decoration:none">Choose a new password</a></p><p style="margin:0;font-size:12px;color:#4b5470;word-break:break-all">Or copy this link: ${esc(url)}</p><p style="margin:16px 0 0;font-size:12px;color:#4b5470">If it was not you, ignore this message: your password stays the same.</p></div>`,
      };
    case "notice_received": {
      // DSA Art. 16(4): confirmation of receipt. Carries only the reference; the notice text is never echoed back.
      const ref = vars.reference ?? "";
      return {
        to,
        subject: `We received your notice (ref ${ref})`,
        text: `Thank you. We received your notice about content on Review Platform (reference ${ref}).\n\nOur team reviews it and decides without undue delay. We will email you when we have decided.\n\nIf you did not send this notice, you can ignore this message.`,
        html: `<p>Thank you. We received your notice about content on Review Platform (reference <strong>${esc(ref)}</strong>).</p><p>Our team reviews it and decides without undue delay. We will email you when we have decided.</p><p>If you did not send this notice, you can ignore this message.</p>`,
      };
    }
    case "notice_decided": {
      // DSA Art. 16(5): the decision on the notice, with the possibility of redress (out-of-court settlement or courts).
      const ref = vars.reference ?? "";
      const acted = vars.outcome === "ACTION_TAKEN";
      const line = acted
        ? "We reviewed the content you reported and took action: it was removed or restricted."
        : "We reviewed the content you reported and decided it does not break the law or our rules, so it stays online.";
      return {
        to,
        subject: `Decision on your notice (ref ${ref})`,
        text: `${line}\n\nReference: ${ref}\n\nIf you disagree, you can reply with more information, use an out-of-court dispute settlement body, or go to court.`,
        html: `<p>${esc(line)}</p><p>Reference: <strong>${esc(ref)}</strong></p><p>If you disagree, you can reply with more information, use an out-of-court dispute settlement body, or go to court.</p>`,
      };
    }
    case "account_exists":
      return {
        to,
        subject: "Someone tried to register with your email",
        text: `Someone tried to create an account with this email address, but an account already exists.\n\nSign in here: ${url}\n\nIf this was you, just sign in. If not, you can ignore this message.`,
        html: `<p>Someone tried to create an account with this email address, but an account already exists.</p><p><a href="${esc(url)}">Sign in</a></p><p>If this was not you, you can ignore this message.</p>`,
      };
    case "seller_invitation":
      return {
        to,
        subject: "You have been invited to join a seller account",
        text: `You have been invited to join a seller account (link valid for 7 days). Sign in with this email address, then open:\n\n${url}\n\nIf you did not expect this, ignore this message.`,
        html: `<p>You have been invited to join a seller account (link valid for 7 days). Sign in with this email address, then open:</p><p><a href="${esc(url)}">Accept invitation</a></p><p>If you did not expect this, ignore this message.</p>`,
      };
    case "claim_notice": {
      const headline = vars.headline ?? "Update on your ownership claim";
      return {
        to,
        subject: headline,
        text: `${headline}\n\nOpen your seller dashboard for details: ${url}`,
        html: `<p>${esc(headline)}</p><p><a href="${esc(url)}">Open seller dashboard</a></p>`,
      };
    }
    case "security_alert": {
      // Mandatory 2FA / recovery alerts (SEC-M3B-01). Fixed text per kind; carries no code, secret, IP or token.
      const headline = vars.headline ?? "Security alert for your account";
      const detail = vars.detail ?? "";
      return {
        to,
        subject: headline,
        text: `${headline}\n\n${detail}\n\nIf this was not you, sign in and change your password now, then review your two-factor settings: ${url}`,
        html: `<p>${esc(headline)}</p><p>${esc(detail)}</p><p>If this was not you, sign in and change your password now, then review your two-factor settings: <a href="${esc(url)}">Account security</a></p>`,
      };
    }
    case "ownership_transfer": {
      // Fixed template (m3b-spec 3.5): seller public URL, kind, handles and UTC time only. `url` is the cancel link with the token in the fragment.
      const body = `${vars.kind ?? ""} for ${vars.sellerUrl ?? ""}. Requested by @${vars.initiator ?? ""}, target @${vars.target ?? ""}. It takes effect no earlier than ${vars.executeAfter ?? ""} (UTC).`;
      return {
        to,
        subject: vars.reminder === "1" ? "Reminder: a seller ownership change takes effect in 24 hours" : "A seller ownership change was requested",
        text: `${body}\n\nIf you did not expect this, cancel it here (this link replaces any earlier one):\n${url}`,
        html: `<p>${esc(body)}</p><p><a href="${esc(url)}">Cancel this ownership change</a> (this link replaces any earlier one)</p>`,
      };
    }
    case "claim_business_email": {
      // Fixed template, no seller-controlled free text (m3b-spec 4.7). `vars.sellerUrl` is our own /sellers/<slug> page.
      const domain = vars.domain ?? "";
      const sellerUrl = vars.sellerUrl ?? "";
      return {
        to,
        subject: "Confirm your ownership claim by email",
        text: `Someone asked to claim a seller profile on Review Platform using an address at ${domain} (link valid for 24 hours).\n\nSeller page: ${sellerUrl}\n\nConfirm, or tell us this was not you, here:\n${url}\n\nIf you do not recognise this, open the link and choose "This wasn't me".`,
        html: `<p>Someone asked to claim a seller profile on Review Platform using an address at ${esc(domain)} (link valid for 24 hours).</p><p>Seller page: <a href="${esc(sellerUrl)}">${esc(sellerUrl)}</a></p><p><a href="${esc(url)}">Confirm or deny this claim</a></p><p>If you do not recognise this, open the link and choose "This wasn't me".</p>`,
      };
    }
  }
}

/** In-memory provider for unit/integration tests. Never prints mail (tokens) anywhere. */
export class FakeMailProvider implements MailProvider {
  readonly sent: Array<RenderedMail & { idempotencyKey: string }> = [];
  async send(mail: RenderedMail, opts: { idempotencyKey: string }) {
    if (!this.sent.some((m) => m.idempotencyKey === opts.idempotencyKey)) this.sent.push({ ...mail, idempotencyKey: opts.idempotencyKey });
    return { providerMessageId: `fake-${this.sent.length}` };
  }
}

export type SmtpTransportOptions = string | { host: string; port: number; secure: boolean; requireTLS?: boolean; auth?: { user: string; pass: string } };

/** SMTP provider: Mailpit in dev (plain, port 1025), or real Nodemailer SMTP (Gmail, Brevo, Resend, Zoho, etc.) with TLS in prod. */
export class SmtpMailProvider implements MailProvider {
  private transport;
  constructor(smtp: SmtpTransportOptions, private from: string) {
    this.transport = nodemailer.createTransport(smtp);
  }
  async send(mail: RenderedMail, opts: { idempotencyKey: string }) {
    try {
      const info = await this.transport.sendMail(buildMessage(this.from, mail, opts.idempotencyKey));
      return { providerMessageId: String(info.messageId) };
    } catch (e) {
      throw new MailTransientError(e instanceof Error ? e.message.slice(0, 200) : "smtp error");
    }
  }
}

export interface MailEnv {
  MAIL_PROVIDER?: string;
  SMTP_URL?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_SECURE?: string;
  MAIL_FROM?: string;
  NODE_ENV?: string;
}

export function createMailProvider(env: MailEnv = process.env): MailProvider {
  const kind = env.MAIL_PROVIDER ?? "smtp";
  if (kind === "fake") {
    if (env.NODE_ENV === "production") throw new Error("MAIL_PROVIDER=fake is not allowed in production");
    return new FakeMailProvider();
  }
  if (kind !== "smtp") throw new Error(`Unknown MAIL_PROVIDER: ${kind}`);
  const from = env.MAIL_FROM ?? (env.SMTP_USER ? `Review Platform <${env.SMTP_USER}>` : "Review Platform <no-reply@localhost>");
  if (env.SMTP_HOST) {
    const port = Number(env.SMTP_PORT || (env.SMTP_SECURE === "true" ? 465 : 587));
    const secure = env.SMTP_SECURE === "true" || port === 465;
    if (env.NODE_ENV === "production" && !secure && env.SMTP_PORT !== "587") {
      throw new Error("SMTP_HOST in production requires SMTP_SECURE=true (465) or STARTTLS on port 587");
    }
    return new SmtpMailProvider(
      {
        host: env.SMTP_HOST,
        port,
        secure,
        ...(!secure && env.NODE_ENV === "production" ? { requireTLS: true } : {}),
        ...(env.SMTP_USER && env.SMTP_PASS ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
      },
      from,
    );
  }
  const url = env.SMTP_URL ?? (env.NODE_ENV === "production" ? undefined : "smtp://127.0.0.1:1025");
  if (!url) throw new Error("SMTP_URL or SMTP_HOST is required in production");
  if (env.NODE_ENV === "production" && !/^smtps:/.test(url) && !/requireTLS=true/.test(url)) throw new Error("SMTP_URL must use TLS in production (smtps:// or ?requireTLS=true)");
  return new SmtpMailProvider(url, from);
}

/** Link base from config only (blocks host-header poisoning). */
export function appUrl(env: { APP_URL?: string; NODE_ENV?: string } = process.env): string {
  const u = env.APP_URL ?? (env.NODE_ENV === "production" ? undefined : "http://localhost:3000");
  if (!u) throw new Error("APP_URL is required in production");
  return u.replace(/\/+$/, "");
}
