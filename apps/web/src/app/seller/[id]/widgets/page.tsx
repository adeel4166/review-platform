import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getSellerDashboard } from "@/server/seller-views";
import { absoluteUrl } from "@/server/seo";
import { CopyButton } from "@/components/seller/ui";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("sg.nav.widgets")} · ${t("app.name")}` };
}

const card = "rounded-lg bg-surface p-5 shadow-sm";

/** Widget gallery: store badge, reviews carousel and per-product reviews, each with copy-paste embed code and a live preview. */
export default async function SellerWidgetsPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/widgets`)}`);
  const d = await getSellerDashboard(db, { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor }, id);
  if (!d) notFound();
  const product = await db.product.findFirst({ where: { sellerId: id, status: "ACTIVE" }, orderBy: { reviewCount: "desc" }, select: { slug: true, name: true } });
  const iframe = (src: string, h: number) => `<iframe src="${src}" title="Reviews" width="100%" height="${h}" style="border:0;max-width:640px" loading="lazy"></iframe>`;
  const widgets = [
    { key: "badge", title: t("sg.w.badge"), body: t("sg.w.badge.body"), src: absoluteUrl(`/embed/sellers/${d.seller.slug}?style=badge`), h: 96 },
    { key: "carousel", title: t("sg.w.carousel"), body: t("sg.w.carousel.body"), src: absoluteUrl(`/embed/sellers/${d.seller.slug}?style=carousel`), h: 300 },
    ...(product ? [{ key: "product", title: t("sg.w.product", { product: product.name }), body: t("sg.w.product.body"), src: absoluteUrl(`/embed/products/${product.slug}`), h: 460 }] : []),
  ];
  return (
    <main className="mx-auto max-w-[1100px] space-y-6 px-4 py-6 md:px-6 md:py-8">
      <div>
        <Link href={`/seller/${id}`} className="text-sm font-semibold text-link hover:underline">← {d.seller.name}</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">{t("sg.w.h1")}</h1>
        <p className="mt-1 text-sm text-text-muted">{t("sg.w.intro")}</p>
      </div>
      {widgets.map((w) => {
        const code = iframe(w.src, w.h);
        return (
          <section key={w.key} className={card} aria-labelledby={`w-${w.key}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 id={`w-${w.key}`} className="text-base font-bold text-text">{w.title}</h2><p className="mt-0.5 text-xs text-text-muted">{w.body}</p></div>
              <CopyButton text={code} what={t("sg.w.code")} />
            </div>
            <pre className="mt-3 overflow-x-auto rounded-md bg-bg-subtle p-3 text-xs"><code>{code}</code></pre>
            <div className="mt-3 rounded-md border border-dashed border-border p-3">
              <iframe src={w.src} title={w.title} width="100%" height={w.h} style={{ border: 0, maxWidth: 640 }} loading="lazy" />
            </div>
          </section>
        );
      })}
      <p className="text-xs text-text-muted">{t("sg.w.seo")}</p>
    </main>
  );
}
