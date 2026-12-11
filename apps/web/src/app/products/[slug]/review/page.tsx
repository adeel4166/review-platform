import Link from "next/link";
import { turnstileSiteKey } from "@/server/turnstile";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { auth } from "@/server/auth";
import { getProduct } from "@/server/products";
import { HttpError } from "@/server/http";
import { ReviewForm } from "@/components/ReviewForm";
import { getT } from "@/i18n/server";
import { Check, ChevronLeft, Lightbulb, ShieldCheck } from "lucide-react";
import { Stars } from "@/components/Stars";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("product.writeReview")} · ${t("app.name")}` };
}

export default async function WriteReviewPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ invite?: string | string[] }> }) {
  const t = await getT();
  const { slug } = await params;
  // A signed one-time token from the business (checked on submit); old "?invite=1" links simply count as not invited.
  const rawInvite = (await searchParams).invite;
  const inviteToken = typeof rawInvite === "string" && rawInvite.length > 20 && rawInvite.length <= 400 ? rawInvite : undefined;
  const product = await getProduct(db, slug, getImageResolver()).catch((e) => { if (e instanceof HttpError && e.status === 404) return null; throw e; });
  if (!product) notFound();
  const href = `/products/${product.slug}`;
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  // Same rule as the product page and the API: one review per person, never from the product's own business or its lister.
  let blocked: "already" | "insider" | null = null;
  if (viewerId) {
    const [existing, row] = await Promise.all([
      db.review.findFirst({ where: { productId: product.id, authorId: viewerId }, select: { id: true } }),
      db.product.findUnique({ where: { id: product.id }, select: { sellerId: true, createdById: true } }),
    ]);
    const member = row?.sellerId ? await db.sellerMember.findFirst({ where: { sellerId: row.sellerId, userId: viewerId }, select: { userId: true } }) : null;
    blocked = member || row?.createdById === viewerId ? "insider" : existing ? "already" : null;
  }
  const signInHref = `/login?callbackUrl=${encodeURIComponent(`${href}/review${inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ""}`)}`;
  const rating = Number(product.ratingAverage);
  return (
    <main className="mx-auto max-w-[1100px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-muted hover:text-link">
        <ChevronLeft aria-hidden="true" className="h-4 w-4" />{t("form.pending.back", { product: product.name })}
      </Link>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-link">{t("product.writeReview")}</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight text-text md:text-[1.9rem]">{t("form.title", { product: product.name })}</h1>
          <p className="mt-2 text-sm text-text-muted">{t("form.lead")}</p>
          <div className="mt-6">
            {blocked ? (
              <p role="status" className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
                {blocked === "insider" ? t("product.insiderNote") : t("form.error.already_reviewed")}{" "}
                <Link className="font-semibold text-link hover:underline" href={blocked === "already" ? `${href}#your-review` : href}>{t("form.pending.back", { product: product.name })}</Link>
              </p>
            ) : viewerId ? (
              <ReviewForm productId={product.id} productName={product.name} productHref={href} inviteToken={inviteToken} captchaSiteKey={turnstileSiteKey()} />
            ) : (
              <div role="status" className="rounded-2xl border border-border bg-surface p-8 text-center shadow-sm">
                <p className="text-text">{t("form.signin.required")}</p>
                <Link className="apx-btn apx-btn-pill mt-4 inline-flex min-h-11 items-center px-6" href={signInHref}>{t("form.signin.link")}</Link>
              </div>
            )}
          </div>
        </div>

        <aside aria-label={t("form.aside")} className="space-y-4 lg:sticky lg:top-24">
          <Link href={href} className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 shadow-sm transition-colors hover:border-primary">
            <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-bg">
              {product.primaryImage
                ? <img src={product.primaryImage.url} alt="" className="h-full w-full object-contain" />
                : <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-2xl font-bold text-on-primary-subtle">{product.name.slice(0, 1).toUpperCase()}</span>}
            </span>
            <span className="min-w-0">
              {product.brandName && <span className="block truncate text-xs font-semibold uppercase tracking-wide text-text-muted">{product.brandName}</span>}
              <span className="line-clamp-2 text-sm font-semibold text-text">{product.name}</span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-text-muted">
                {product.ratingCount > 0 ? <><Stars value={rating} /><span>{rating.toFixed(1)} ({product.reviewCount})</span></> : t("products.noRatings")}
              </span>
            </span>
          </Link>
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold text-text"><Lightbulb aria-hidden="true" className="h-4 w-4 text-link" strokeWidth={2} />{t("form.tips.title")}</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-text-muted">
              {(["form.tips.1", "form.tips.2", "form.tips.3", "form.tips.4"] as const).map((k) => (
                <li key={k} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" strokeWidth={2.5} />{t(k)}</li>
              ))}
            </ul>
          </section>
          <p className="flex gap-2 px-1 text-xs leading-relaxed text-text-muted">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-link" strokeWidth={2} />
            <span>{t("product.howChecked")} <Link href="/trust/how-reviews-work" className="font-semibold text-link hover:underline">{t("product.howCheckedLink")}</Link></span>
          </p>
        </aside>
      </div>
    </main>
  );
}
