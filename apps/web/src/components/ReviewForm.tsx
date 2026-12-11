"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Film, ImagePlus, Loader2, Minus, Plus, RotateCcw, ShieldCheck, Star, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { LIMITS, errorKeyFor, isVideoType, uploadErrorKey, validateMedia, validateReview, type ReviewErrors } from "@/lib/review-form";
import { ApiError, api, putWithProgress, readVideoDuration } from "@/lib/upload";
import { MediaStatusList } from "./MediaStatusList";
import { TurnstileWidget } from "./TurnstileWidget";
import { PROS_CONS_MAX_ITEMS, cleanItems, composeReviewBody } from "@/lib/pros-cons";

type Item = { key: number; file: File; status: "uploading" | "processing" | "failed"; pct: number; reason?: string; durationMs?: number; preview?: string };
interface Slot { assetId: string; uploadUrl: string; headers: Record<string, string> }
type Incentive = "NONE" | "FREE_PRODUCT" | "DISCOUNT" | "PAYMENT" | "OTHER";

const input = "block w-full rounded-xl border border-border bg-bg px-4 py-3 text-[0.95rem] text-text transition-colors placeholder:text-text-muted/70 hover:border-border-strong focus:border-primary focus:bg-surface focus:outline-hidden focus:ring-4 focus:ring-primary/15 aria-[invalid=true]:border-danger";
const card = "rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6";
const step = "flex items-center gap-3 text-[1.05rem] font-bold text-text";
const stepNo = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-sm font-bold text-on-primary-subtle";

export function ReviewForm({ productId, productName, productHref, inviteToken, captchaSiteKey = null }: { productId: string; productName: string; productHref: string; inviteToken?: string; captchaSiteKey?: string | null }) {
  const t = useT();
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pros, setPros] = useState("");
  const [cons, setCons] = useState("");
  const [incentive, setIncentive] = useState<Incentive>("NONE");
  const [gotSomething, setGotSomething] = useState(false);
  const [errors, setErrors] = useState<ReviewErrors>({});
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<{ message: string; signIn: boolean } | null>(null);
  const [done, setDone] = useState(false);
  const reviewId = useRef<string | null>(null); // review already created (retry after media failure must not re-create)
  const counter = useRef(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;
  const uploading = items.some((i) => i.status === "uploading");
  const update = (key: number, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  // Thumbnails use local object URLs: released when the form goes away.
  useEffect(() => () => { for (const i of itemsRef.current) if (i.preview) URL.revokeObjectURL(i.preview); }, []);

  async function upload(file: File, key: number, rid: string) {
    update(key, { status: "uploading", pct: 0, reason: undefined });
    try {
      const item = itemsRef.current.find((x) => x.key === key);
      const slot = await api<Slot>(`/api/reviews/${rid}/media`, { method: "POST", body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size, ...(item?.durationMs ? { durationMs: item.durationMs } : {}) }) });
      await putWithProgress(slot.uploadUrl, file, slot.headers, (pct) => update(key, { pct }));
      await api(`/api/media/${slot.assetId}/confirm`, { method: "POST" });
      update(key, { status: "processing", pct: 100 });
    } catch (e) {
      update(key, { status: "failed", reason: e instanceof ApiError ? e.code : "network" });
    }
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const errs: string[] = [];
    const next: Item[] = [];
    for (const f of Array.from(list)) {
      const all = [...itemsRef.current, ...next];
      const counts = { photos: all.filter((x) => !isVideoType(x.file.type)).length, videos: all.filter((x) => isVideoType(x.file.type)).length };
      const sec = isVideoType(f.type) ? await readVideoDuration(f) : null;
      const err = validateMedia(f, counts, sec, t);
      if (err) errs.push(err);
      else next.push({
        key: ++counter.current, file: f, status: "uploading", pct: 0,
        ...(sec ? { durationMs: Math.max(1, Math.round(sec * 1000)) } : {}),
        ...(!isVideoType(f.type) && typeof URL.createObjectURL === "function" ? { preview: URL.createObjectURL(f) } : {}),
      });
    }
    setFileErrors(errs);
    setItems((xs) => [...xs, ...next]);
  }

  function removeItem(key: number) {
    setItems((xs) => {
      const gone = xs.find((x) => x.key === key);
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return xs.filter((x) => x.key !== key);
    });
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const errs = validateReview({ rating, title, body }, t);
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) { queueMicrotask(() => summaryRef.current?.focus()); return; }
    setSubmitting(true);
    try {
      if (!reviewId.current) {
        const r = await api<{ id: string }>(`/api/products/${productId}/reviews`, {
          method: "POST", body: JSON.stringify({ rating, title: title.trim(), body: composeReviewBody(body, cleanItems(pros), cleanItems(cons)).slice(0, LIMITS.bodyMax), incentive: gotSomething ? incentive : "NONE", ...(inviteToken ? { inviteToken } : {}), ...(captchaToken ? { captchaToken } : {}) }),
        });
        reviewId.current = r.id;
      }
      const rid = reviewId.current;
      // Images attach to the (pending) review after it exists; failures never block the review itself.
      await Promise.all(items.filter((i) => i.status === "uploading" || i.status === "failed").map((i) => upload(i.file, i.key, rid)));
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setFormError({ message: code === "captcha_failed" ? t("auth.err.captcha") : t(errorKeyFor(code)), signIn: code === "unauthenticated" });
      queueMicrotask(() => summaryRef.current?.focus());
      setCaptchaReset((n) => n + 1); // Turnstile tokens are single-use
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <section aria-labelledby="pending-h" role="status" className={`${card} text-center`}>
        <span aria-hidden="true" className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-success-bg text-success">
          <CheckCircle2 className="h-8 w-8" strokeWidth={1.75} />
        </span>
        <h2 id="pending-h" className="mt-4 text-2xl font-bold text-text">{t("form.pending.heading")}</h2>
        <p className="mx-auto mt-2 max-w-md text-text-muted">{t("form.pending.body")}</p>
        {reviewId.current && <div className="mx-auto mt-4 max-w-md text-start"><MediaStatusList reviewId={reviewId.current} /></div>}
        <div className="mx-auto mt-6 max-w-md rounded-xl bg-primary-subtle/60 p-4 text-start">
          <p className="flex items-center gap-2 font-semibold text-text"><ShieldCheck aria-hidden="true" className="h-5 w-5 text-link" strokeWidth={2} />{t("form.pending.proofTitle")}</p>
          <p className="mt-1 text-sm text-text-muted">{t("form.pending.proofBody")}</p>
          <Link href={`${productHref}#your-review`} className="mt-3 inline-flex font-semibold text-link hover:underline">{t("form.pending.proofCta")}</Link>
        </div>
        <Link href={productHref} className="apx-btn apx-btn-pill mt-6 inline-flex min-h-11 items-center px-6">{t("form.pending.back", { product: productName })}</Link>
      </section>
    );
  }

  const errorList = [
    ...(errors.rating ? [{ id: "rating", msg: errors.rating }] : []),
    ...(errors.title ? [{ id: "title", msg: errors.title }] : []),
    ...(errors.body ? [{ id: "body", msg: errors.body }] : []),
  ];
  const rid = (k: string) => `${k}-error`;
  const shown = hover || rating;
  const bodyLeft = Math.max(0, LIMITS.bodyMin - body.trim().length);
  const mediaFull = items.length >= LIMITS.mediaMax + LIMITS.videoMax;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <div ref={summaryRef} tabIndex={-1} role={errorList.length || formError ? "alert" : undefined} className="space-y-3 empty:hidden focus:outline-hidden">
        {errorList.length > 0 && (
          <div className="flex gap-3 rounded-xl border border-danger/30 bg-danger-bg p-4 text-danger">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
            <div>
              <p className="font-semibold">{t("form.errorSummary")}</p>
              <ul className="mt-1 list-disc ps-5 text-sm">
                {errorList.map((e) => (<li key={e.id}><a href={`#${e.id}`} className="underline">{e.msg}</a></li>))}
              </ul>
            </div>
          </div>
        )}
        {formError && (
          <p className="flex gap-3 rounded-xl border border-danger/30 bg-danger-bg p-4 text-sm text-danger">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
            <span>{formError.message} {formError.signIn && <a className="font-semibold underline" href={`/login?callbackUrl=${encodeURIComponent(productHref + "/review")}`}>{t("form.signin.link")}</a>}</span>
          </p>
        )}
      </div>

      {/* 1. Rating */}
      <section className={card}>
        <fieldset aria-describedby={errors.rating ? rid("rating") : undefined}>
          <legend className={step}><span aria-hidden="true" className={stepNo}>1</span>{t("form.rating.legend")} <span className="text-sm font-normal text-text-muted">({t("form.required")})</span></legend>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <div id="rating" tabIndex={-1} className="flex gap-1" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} onMouseEnter={() => setHover(n)}
                  className="group relative cursor-pointer rounded-lg p-1 transition-transform hover:scale-110 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
                  <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
                  <Star aria-hidden="true" strokeWidth={1.5}
                    className={`h-10 w-10 transition-colors sm:h-11 sm:w-11 ${n <= shown ? "fill-star text-star" : "fill-transparent text-border-strong"}`} />
                  <span className="sr-only">{t("form.rating.option", { n, s: n === 1 ? "" : "s" })}</span>
                </label>
              ))}
            </div>
            <p aria-hidden="true" className={`min-w-28 text-base font-semibold ${shown ? "text-text" : "text-text-muted"}`}>
              {shown ? t(`form.rating.word.${shown as 1 | 2 | 3 | 4 | 5}`) : t("form.rating.tap")}
            </p>
          </div>
          {errors.rating && <p id={rid("rating")} className="mt-3 text-sm text-danger">{errors.rating}</p>}
        </fieldset>
      </section>

      {/* 2. Review */}
      <section className={card}>
        <h2 className={step}><span aria-hidden="true" className={stepNo}>2</span>{t("form.section.write")}</h2>
        <div className="mt-5 space-y-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="title" className="text-sm font-semibold text-text">{t("form.title.label")} <span className="font-normal text-text-muted">({t("form.required")})</span></label>
              <span aria-hidden="true" className="text-xs tabular-nums text-text-muted">{title.length}/{LIMITS.titleMax}</span>
            </div>
            <input id="title" name="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.titleMax}
              placeholder={t("form.title.placeholder")}
              aria-required="true" aria-invalid={!!errors.title} aria-describedby={errors.title ? rid("title") : undefined} className={`${input} mt-2`} />
            {errors.title && <p id={rid("title")} className="mt-1.5 text-sm text-danger">{errors.title}</p>}
          </div>

          <div>
            <label htmlFor="body" className="text-sm font-semibold text-text">{t("form.body.label")} <span className="font-normal text-text-muted">({t("form.required")})</span></label>
            <p id="body-hint" className="mt-0.5 text-xs text-text-muted">{t("form.body.hint", { min: LIMITS.bodyMin })}</p>
            <textarea id="body" name="body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.bodyMax}
              placeholder={t("form.body.placeholder")}
              aria-required="true" aria-invalid={!!errors.body} aria-describedby={`body-hint${errors.body ? ` ${rid("body")}` : ""}`} className={`${input} mt-2 resize-y leading-relaxed`} />
            <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
              <span className={bodyLeft ? "text-text-muted" : "inline-flex items-center gap-1 font-medium text-success"}>
                {bodyLeft ? t("form.body.more", { n: bodyLeft }) : <><CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />{t("form.body.enough")}</>}
              </span>
              <span className="tabular-nums text-text-muted">{t("form.counter", { count: body.length, max: LIMITS.bodyMax })}</span>
            </div>
            {errors.body && <p id={rid("body")} className="mt-1.5 text-sm text-danger">{errors.body}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-success/25 bg-success-bg/40 p-4">
              <label htmlFor="pros" className="flex items-center gap-2 text-sm font-semibold text-text">
                <span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-success text-on-primary"><Plus className="h-3.5 w-3.5" strokeWidth={3} /></span>
                {t("form.pros.label")} <span className="font-normal text-text-muted">{t("notice.optional")}</span>
              </label>
              <p id="pros-hint" className="mt-0.5 text-xs text-text-muted">{t("form.prosCons.hint", { max: PROS_CONS_MAX_ITEMS })}</p>
              <textarea id="pros" name="pros" rows={3} value={pros} onChange={(e) => setPros(e.target.value)} maxLength={700} aria-describedby="pros-hint" placeholder={t("form.pros.placeholder")} className={`${input} mt-2 bg-surface`} />
            </div>
            <div className="rounded-xl border border-danger/20 bg-danger-bg/40 p-4">
              <label htmlFor="cons" className="flex items-center gap-2 text-sm font-semibold text-text">
                <span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-danger text-on-primary"><Minus className="h-3.5 w-3.5" strokeWidth={3} /></span>
                {t("form.cons.label")} <span className="font-normal text-text-muted">{t("notice.optional")}</span>
              </label>
              <p id="cons-hint" className="mt-0.5 text-xs text-text-muted">{t("form.prosCons.hint", { max: PROS_CONS_MAX_ITEMS })}</p>
              <textarea id="cons" name="cons" rows={3} value={cons} onChange={(e) => setCons(e.target.value)} maxLength={700} aria-describedby="cons-hint" placeholder={t("form.cons.placeholder")} className={`${input} mt-2 bg-surface`} />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Photos */}
      <section className={card}>
        <fieldset>
          <legend className={step}><span aria-hidden="true" className={stepNo}>3</span>{t("form.photos.legend")}</legend>
          <p id="photos-hint" className="mt-1 ps-10 text-xs text-text-muted">{t("form.media.hint", { photos: LIMITS.mediaMax, videos: LIMITS.videoMax })}</p>
          <label htmlFor="photos"
            onDragOver={(e) => { e.preventDefault(); if (!mediaFull) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); if (!mediaFull) void addFiles(e.dataTransfer.files); }}
            className={`mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
              mediaFull ? "cursor-not-allowed border-border opacity-60" : dragging ? "cursor-copy border-primary bg-primary-subtle/50" : "cursor-pointer border-border-strong hover:border-primary hover:bg-primary-subtle/30"} focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus`}>
            <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-subtle text-on-primary-subtle"><ImagePlus className="h-6 w-6" strokeWidth={1.75} /></span>
            <span className="text-sm font-semibold text-text">{t("form.photos.drop")} <span className="text-link underline">{t("form.photos.browse")}</span></span>
            <span className="text-xs text-text-muted">{t("form.photos.types")}</span>
            <input ref={fileInput} id="photos" type="file" accept={[...LIMITS.mime, ...LIMITS.videoMime].join(",")} multiple aria-describedby="photos-hint"
              onChange={(e) => { const el = e.target; void addFiles(el.files).then(() => { el.value = ""; }); }}
              disabled={mediaFull} aria-label={t("form.media.choose")} className="sr-only" />
          </label>
          {fileErrors.length > 0 && <ul role="alert" className="mt-2 space-y-1 text-sm text-danger">{fileErrors.map((m) => <li key={m}>{m}</li>)}</ul>}
          {items.length > 0 && (
            <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
              {items.map((i) => (
                <li key={i.key} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-bg">
                  {i.preview ? <img src={i.preview} alt="" className="h-full w-full object-cover" />
                    : <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-text-muted"><Film aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} /><span className="w-full truncate text-center text-[11px]">{i.file.name}</span></span>}
                  <span role="status" className={`absolute inset-x-0 bottom-0 flex items-center gap-1 px-2 py-1 text-[11px] font-semibold ${
                    i.status === "failed" ? "bg-danger text-on-primary" : "bg-black/55 text-white"} ${i.status === "uploading" && !reviewId.current ? "sr-only" : ""}`}>
                    {i.status === "uploading" ? (reviewId.current ? <><Loader2 aria-hidden="true" className="h-3 w-3 animate-spin motion-reduce:animate-none" />{t("form.photo.uploading", { pct: i.pct })}</> : "")
                      : i.status === "processing" ? t("form.photo.processing")
                      : <span className="truncate">{t("form.media.failedItem", { name: i.file.name, message: t(uploadErrorKey(i.reason)) })}</span>}
                  </span>
                  {i.status === "uploading" && reviewId.current && (
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-black/20"><span className="block h-full bg-primary transition-[width]" style={{ width: `${i.pct}%` }} /></span>
                  )}
                  <span className="absolute end-1.5 top-1.5 flex gap-1">
                    {i.status === "failed" && reviewId.current && (
                      <button type="button" aria-label={t("form.media.retry", { name: i.file.name })} onClick={() => void upload(i.file, i.key, reviewId.current!)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface text-text shadow hover:bg-primary hover:text-on-primary"><RotateCcw aria-hidden="true" className="h-3.5 w-3.5" /></button>
                    )}
                    {!submitting && i.status !== "processing" && (
                      <button type="button" aria-label={t("form.photo.remove", { name: i.file.name })} onClick={() => removeItem(i.key)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface text-text shadow hover:bg-danger hover:text-on-primary"><X aria-hidden="true" className="h-3.5 w-3.5" /></button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      </section>

      {/* 4. Disclosure */}
      <section className={card}>
        <fieldset>
          <legend className={step}><span aria-hidden="true" className={stepNo}>4</span>{t("form.incentive.label")}</legend>
          <p id="incentive-hint" className="mt-1 ps-10 text-xs text-text-muted">{t("form.incentive.hint")}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[false, true].map((yes) => (
              <label key={String(yes)} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-sm font-medium transition-colors ${
                gotSomething === yes ? "border-primary bg-primary-subtle/50 text-text" : "border-border text-text hover:border-border-strong"} focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus`}>
                <input type="radio" name="got-something" checked={gotSomething === yes} aria-describedby="incentive-hint"
                  onChange={() => { setGotSomething(yes); setIncentive(yes ? "FREE_PRODUCT" : "NONE"); }} className="h-4 w-4 accent-primary" />
                {yes ? t("form.incentive.yes") : t("form.incentive.NONE")}
              </label>
            ))}
          </div>
          {gotSomething && (
            <div className="mt-3">
              <label htmlFor="incentive" className="text-sm font-semibold text-text">{t("form.incentive.which")}</label>
              <select id="incentive" name="incentive" value={incentive} onChange={(e) => setIncentive(e.target.value as Incentive)} className={`${input} mt-2`}>
                {(["FREE_PRODUCT", "DISCOUNT", "PAYMENT", "OTHER"] as const).map((v) => <option key={v} value={v}>{t(`form.incentive.${v}`)}</option>)}
              </select>
            </div>
          )}
        </fieldset>
      </section>

      <TurnstileWidget siteKey={captchaSiteKey} onToken={setCaptchaToken} resetKey={captchaReset} />

      <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-2xl border border-border bg-surface/95 p-3 sm:p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="hidden items-center gap-2 text-xs text-text-muted sm:flex">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-link" strokeWidth={2} />{t("form.footerNote")}
        </p>
        <div className="flex flex-col items-stretch gap-1 sm:items-end">
          <button type="submit" disabled={submitting || uploading && !!reviewId.current} aria-describedby={submitting ? "submit-reason" : undefined}
            className="apx-btn apx-btn-pill inline-flex min-h-12 items-center justify-center gap-2 px-8 text-[0.95rem] disabled:opacity-60">
            {submitting && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {submitting ? t("form.submitting") : t("form.submit")}
          </button>
          {submitting && uploading && <p id="submit-reason" className="text-xs text-text-muted">{t("form.submitBlocked")}</p>}
        </div>
      </div>
    </form>
  );
}
