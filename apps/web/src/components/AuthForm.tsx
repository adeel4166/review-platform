"use client";

import { useRef, useState } from "react";
import { TurnstileWidget } from "./TurnstileWidget";
import Link from "next/link";
import { useT } from "@/i18n/client";

const MIN_PASSWORD = 10;
const field = "mt-2 block h-12 w-full rounded-[18px] border border-transparent bg-surface px-4 text-[0.9rem] text-text transition-shadow placeholder:text-text-muted/80 focus:outline-hidden focus:ring-2 focus:ring-primary motion-reduce:transition-none";
const button = "inline-flex h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-[0.95rem] font-bold text-on-primary transition-[background-color,box-shadow,transform] hover:-translate-y-px hover:bg-primary-hover hover:shadow-glow focus-visible:ring-2 focus-visible:ring-focus outline-hidden motion-reduce:transition-none motion-reduce:hover:translate-y-0";

// Inline copies of the three lucide icons (same paths and stroke defaults): importing lucide-react here pulled its ~1.3 KB
// runtime into the /login and /register first load, which the 150 KB auth bundle budget cannot fit.
function Svg({ className, strokeWidth = 2, children }: { className?: string; strokeWidth?: number; children: React.ReactNode }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const AlertCircle = ({ className }: { className?: string }) => (
  <Svg className={className}><circle cx="12" cy="12" r="10" /><line x1="12" x2="12" y1="8" y2="12" /><line x1="12" x2="12.01" y1="16" y2="16" /></Svg>
);
const Eye = ({ className, strokeWidth }: { className?: string; strokeWidth?: number }) => (
  <Svg className={className} strokeWidth={strokeWidth}>
    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);
const EyeOff = ({ className, strokeWidth }: { className?: string; strokeWidth?: number }) => (
  <Svg className={className} strokeWidth={strokeWidth}>
    <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
    <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
    <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
    <path d="m2 2 20 20" />
  </Svg>
);

type Errors = Partial<Record<"email" | "password" | "displayName" | "handle" | "terms", string>>;

function PasswordField({ id, autoComplete, placeholder, error, hint }: { id: string; autoComplete: string; placeholder?: string; error?: string; hint?: string }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-text">{t("auth.password")}</label>
      {hint && <p id={`${id}-hint`} className="mt-0.5 text-xs text-text-muted">{hint}</p>}
      <div className="relative">
        <input
          id={id}
          name="password"
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder ?? t("auth.password.placeholder")}
          className={`${field} pe-11`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          aria-pressed={shown}
          aria-label={shown ? t("auth.password.hide") : t("auth.password.show")}
          onClick={() => setShown((s) => !s)}
          className="absolute end-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-primary-subtle hover:text-link motion-reduce:transition-none"
        >
          {shown ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function TextField({ id, name, label, type = "text", autoComplete, placeholder, error, hint }: {
  id: string; name: string; label: string; type?: string; autoComplete: string; placeholder?: string; error?: string; hint?: string;
}) {
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-text">{label}</label>
      {hint && <p id={`${id}-hint`} className="mt-0.5 text-xs text-text-muted">{hint}</p>}
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={field}
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function signInWithCredentials(email: string, password: string): Promise<"ok" | "pending" | "invalid" | "throttled" | "error"> {
  const csrf = await fetch("/api/auth/csrf");
  if (!csrf.ok) return "error";
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const res = await fetch("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken, email, password, json: "true" }),
  });
  if (res.status === 429) return "throttled";
  if (res.status >= 500) return "error";
  const session = (await (await fetch("/api/auth/session")).json().catch(() => null)) as { user?: { id?: string }; pending?: boolean } | null;
  if (session?.pending) return "pending"; // password accepted, second factor still required
  return session?.user?.id ? "ok" : "invalid";
}

function retryAfter(res: Response): number | null {
  const n = Number(res.headers.get("Retry-After"));
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : null;
}

function useAuthState() {
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const focusSummary = () => queueMicrotask(() => summaryRef.current?.focus());
  return { errors, setErrors, formError, setFormError, busy, setBusy, summaryRef, focusSummary };
}

function Summary({ s }: { s: ReturnType<typeof useAuthState> }) {
  const t = useT();
  const msgs = Object.values(s.errors);
  return (
    <div ref={s.summaryRef} tabIndex={-1} className="focus:outline-none">
      {s.formError && (
        <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-bg px-3.5 py-2.5 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{s.formError}</span>
        </p>
      )}
      {msgs.length > 0 && (
        <div role="alert" className="rounded-md bg-danger-bg px-3.5 py-2.5 text-sm text-danger">
          <p className="font-semibold">{t("auth.errorSummary")}</p>
          <ul className="mt-1 list-disc pl-5 text-xs">{msgs.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export function LoginForm({ callbackUrl, hideFooterLink = false }: { callbackUrl: string; hideFooterLink?: boolean }) {
  const t = useT();
  const s = useAuthState();

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (s.busy) return;
    const fd = new FormData(ev.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const errs: Errors = {};
    if (!EMAIL_RE.test(email)) errs.email = t("auth.err.email");
    if (!password) errs.password = t("auth.err.passwordRequired");
    s.setErrors(errs);
    s.setFormError(null);
    if (Object.keys(errs).length) return s.focusSummary();
    s.setBusy(true);
    try {
      const r = await signInWithCredentials(email, password);
      if (r === "ok") { window.location.assign(callbackUrl); return; } // full load so the new session cookie is used
      if (r === "pending") { window.location.assign(callbackUrl === "/" ? "/login/2fa" : `/login/2fa?callbackUrl=${encodeURIComponent(callbackUrl)}`); return; }
      s.setFormError(r === "invalid" ? t("login.error.invalid") : r === "throttled" ? t("login.error.throttledNoTime") : t("login.error.generic"));
    } catch {
      s.setFormError(t("login.error.generic"));
    }
    s.setBusy(false);
    s.focusSummary();
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={s.busy} className="mt-7 space-y-5">
      <Summary s={s} />
      <TextField id="email" name="email" label={t("auth.email")} type="email" autoComplete="username" placeholder="you@example.com" error={s.errors.email} />
      <PasswordField id="password" autoComplete="current-password" placeholder="••••••••" error={s.errors.password} />
      <p className="-mt-2 text-end text-sm"><Link className="font-semibold text-link hover:underline" href="/forgot-password">{t("reset.forgotLink")}</Link></p>
      <button type="submit" className={button} aria-disabled={s.busy}>{s.busy ? t("login.submitting") : t("login.submit")}</button>
      {!hideFooterLink && (
        <p className="pt-1 text-center text-sm text-text-muted">
          {t("login.newHere")}{" "}
          <Link className="font-semibold text-link hover:underline" href={callbackUrl === "/" ? "/register" : `/register?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
            {t("login.createAccount")}
          </Link>
        </p>
      )}
    </form>
  );
}

export function RegisterForm({ callbackUrl, hideFooterLink = false, captchaSiteKey = null }: { callbackUrl: string; hideFooterLink?: boolean; captchaSiteKey?: string | null }) {
  const t = useT();
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const s = useAuthState();
  const [sent, setSent] = useState(false);

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (s.busy) return;
    const fd = new FormData(ev.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const displayName = String(fd.get("displayName") ?? "").trim();
    const handle = String(fd.get("handle") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const errs: Errors = {};
    if (!EMAIL_RE.test(email) || email.length > 254) errs.email = t("auth.err.email");
    if (!displayName || displayName.length > 64) errs.displayName = t("auth.err.displayName");
    if (!/^[a-z0-9_]{3,32}$/.test(handle)) errs.handle = t("auth.err.handle");
    if (password.length < MIN_PASSWORD || password.length > 128) errs.password = t("auth.err.passwordMin", { min: MIN_PASSWORD });
    const acceptTerms = fd.get("acceptTerms") === "on";
    if (!acceptTerms) errs.terms = t("auth.err.terms");
    s.setErrors(errs);
    s.setFormError(null);
    if (Object.keys(errs).length) return s.focusSummary();
    s.setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, handle, displayName, acceptTerms: true, ...(captchaToken ? { captchaToken } : {}) }),
      });
      if (res.status === 429) {
        const secs = retryAfter(res);
        s.setFormError(secs ? t("login.error.throttled", { seconds: secs }) : t("register.error.throttled"));
      } else if (res.status === 202) {
        setSent(true); // identical for new and existing emails (SEC-05); no automatic sign-in
        return;
      } else if (res.status === 400 && ((await res.clone().json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code === "captcha_failed") {
        s.setFormError(t("auth.err.captcha"));
      } else if (res.status === 409 || res.status === 400) {
        s.setFormError(t("register.error.failed")); // generic: never reveals which field collided
      } else {
        s.setFormError(t("register.error.generic"));
      }
    } catch {
      s.setFormError(t("register.error.generic"));
    }
    s.setBusy(false);
    setCaptchaReset((n) => n + 1); // Turnstile tokens are single-use
    s.focusSummary();
  }

  if (sent) {
    return (
      <div className="mt-5 space-y-4 rounded-md bg-success-bg p-4 text-sm text-success">
        <p role="status" className="leading-relaxed">{t("register.sent")}</p>
        <Link className="inline-block font-semibold text-link hover:underline" href={callbackUrl === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
          {t("register.signIn")}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={s.busy} className="mt-7 space-y-5">
      <Summary s={s} />
      <div className="grid gap-3.5 sm:grid-cols-2">
        <TextField id="displayName" name="displayName" label={t("auth.displayName")} autoComplete="name" placeholder={t("auth.displayName.placeholder")} error={s.errors.displayName} />
        <TextField id="handle" name="handle" label={t("auth.handle")} autoComplete="username" placeholder={t("auth.handle.placeholder")} error={s.errors.handle} />
      </div>
      <TextField id="email" name="email" label={t("auth.email")} type="email" autoComplete="email" placeholder="you@example.com" error={s.errors.email} />
      <PasswordField id="password" autoComplete="new-password" placeholder={t("auth.password.newPlaceholder")} hint={t("auth.password.hint", { min: MIN_PASSWORD })} error={s.errors.password} />
      <div>
        <label className="flex items-start gap-2.5 text-sm text-text">
          <input id="acceptTerms" name="acceptTerms" type="checkbox" aria-invalid={s.errors.terms ? true : undefined} aria-describedby={s.errors.terms ? "acceptTerms-err" : undefined} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary)]" />
          <span>{t("auth.terms.accept").split(/(\{terms\}|\{privacy\})/).map((part, i) =>
            part === "{terms}" ? <Link key={i} className="font-semibold text-link hover:underline" href="/terms" target="_blank">{t("auth.terms.terms")}</Link>
            : part === "{privacy}" ? <Link key={i} className="font-semibold text-link hover:underline" href="/privacy" target="_blank">{t("auth.terms.privacy")}</Link>
            : part)}</span>
        </label>
        {s.errors.terms && <p id="acceptTerms-err" className="mt-1.5 text-sm text-danger">{s.errors.terms}</p>}
      </div>
      <TurnstileWidget siteKey={captchaSiteKey} onToken={setCaptchaToken} resetKey={captchaReset} />
      <button type="submit" className={button} aria-disabled={s.busy}>{s.busy ? t("register.submitting") : t("register.submit")}</button>
      {!hideFooterLink && (
        <p className="pt-1 text-center text-sm text-text-muted">
          {t("register.haveAccount")}{" "}
          <Link className="font-semibold text-link hover:underline" href={callbackUrl === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
            {t("register.signIn")}
          </Link>
        </p>
      )}
    </form>
  );
}
