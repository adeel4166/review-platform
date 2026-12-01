import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("trust.verified.title")} · ${t("app.name")}` };
}

/** Methodology page the Verified purchase tooltip links to (m4-m5-spec 5.1). Legal review of the copy is tracked outside the UI (L-2). */
export default async function VerifiedPurchasesPage() {
  const t = await getT();
  return (
    <main className="mx-auto max-w-reading px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t("trust.verified.title")}</h1>
      <p className="mt-4">{t("trust.verified.p1")}</p>
      <p className="mt-3">{t("trust.verified.p2")}</p>
      <p className="mt-3">{t("trust.verified.p3")}</p>
    </main>
  );
}
