import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { HttpError } from "@/server/http";
import { loadSellerProfile } from "@/server/seller-inbox";
import { ProfileForm } from "@/components/seller/growth/client";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("sg.nav.profile")} · ${t("app.name")}` };
}

/** Public business details (about, website, contact, WhatsApp) shown on the business page. Owners/managers edit. */
export default async function SellerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/profile`)}`);
  const p = await loadSellerProfile(db, { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor }, id).catch((e) => { if (e instanceof HttpError && e.status === 404) return null; throw e; });
  if (!p) notFound();
  return (
    <main className="mx-auto max-w-[800px] space-y-6 px-4 py-6 md:px-6 md:py-8">
      <div>
        <Link href={`/seller/${id}`} className="text-sm font-semibold text-link hover:underline">← {p.name}</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">{t("sg.profile.h1")}</h1>
        <p className="mt-1 text-sm text-text-muted">{t("sg.profile.intro")} <Link href={`/sellers/${p.slug}`} className="font-semibold text-link hover:underline">{t("sg.profile.view")}</Link></p>
      </div>
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <ProfileForm sellerId={id} canEdit={p.canEdit} initial={{ description: p.description, websiteUrl: p.websiteUrl, contactEmail: p.contactEmail, contactPhone: p.contactPhone, whatsapp: p.whatsapp }} />
      </section>
    </main>
  );
}
