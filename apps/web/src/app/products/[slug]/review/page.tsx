import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { auth } from "@/server/auth";
import { getProduct } from "@/server/products";
import { HttpError } from "@/server/http";
import { ReviewForm } from "@/components/ReviewForm";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("product.writeReview")} · ${t("app.name")}` };

export default async function WriteReviewPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ invite?: string }> }) {
  const { slug } = await params;
  const invited = (await searchParams).invite === "1";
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
  return (
    <main className="mx-auto max-w-content px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t("form.title", { product: product.name })}</h1>
      <div className="mt-6 max-w-2xl rounded-xl border border-border bg-surface p-4 shadow-md md:p-6">
        {blocked ? (
          <p role="status">
            {blocked === "insider" ? t("product.insiderNote") : t("form.error.already_reviewed")}{" "}
            <Link className="text-link underline" href={blocked === "already" ? `${href}#your-review` : href}>{t("form.pending.back", { product: product.name })}</Link>
          </p>
        ) : viewerId ? (
          <ReviewForm productId={product.id} productName={product.name} productHref={href} invited={invited} />
        ) : (
          <p role="status">
            {t("form.signin.required")}{" "}
            <Link className="text-link underline" href={`/login?callbackUrl=${encodeURIComponent(`${href}/review${invited ? "?invite=1" : ""}`)}`}>{t("form.signin.link")}</Link>
          </p>
        )}
      </div>
    </main>
  );
}
