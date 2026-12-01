import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("footer.help")} · ${t("app.name")}`, description: t("pages.help.metaDescription") };
}

export default async function HelpPage() {
  const t = await getT();
  const FAQ: { q: string; a: React.ReactNode }[] = [
    { q: t("pages.help.q1"), a: <>{t("pages.help.a1.pre")} <Link href="/account/submissions">{t("pages.link.myReviews")}</Link>.</> },
    { q: t("pages.help.q2"), a: <>{t("pages.help.a2")} <Link href="/trust/verified-purchases">{t("pages.help.a2.link")}</Link>.</> },
    { q: t("pages.help.q3"), a: <>{t("pages.help.a3")}</> },
    { q: t("pages.help.q4"), a: <>{t("pages.help.a4")}</> },
    { q: t("pages.help.q5"), a: <>{t("pages.help.a5.pre")} <Link href="/account/submissions">{t("pages.link.myReviews")}</Link> {t("pages.help.a5.post")}</> },
    { q: t("pages.help.q6"), a: <>{t("pages.help.a6.pre")} <Link href="/forgot-password">{t("pages.help.a6.link")}</Link> {t("pages.help.a6.post")}</> },
    { q: t("pages.help.q7"), a: <>{t("pages.help.a7.pre")} <Link href="/account/blocked">{t("pages.blocked.back")}</Link>.</> },
    { q: t("pages.help.q8"), a: <>{t("pages.help.a8.pre")} <Link href="/sellers/new">{t("pages.link.setUpBusiness")}</Link>. {t("pages.help.a8.post")}</> },
    { q: t("pages.help.q9"), a: <>{t("pages.help.a9")} <Link href="/trust/how-reviews-work">{t("pages.link.howReviewsWork")}</Link>.</> },
    { q: t("pages.help.q10"), a: <>{t("pages.help.a10.pre")} <Link href="/account/profile">{t("pages.blocked.back")}</Link>: {t("pages.help.a10.post")}</> },
  ];
  return (
    <StaticPage title={t("footer.help")} intro={t("pages.help.intro")}>
      {FAQ.map((f) => (
        <section key={f.q}>
          <h2>{f.q}</h2>
          <p className="mt-1">{f.a}</p>
        </section>
      ))}
      <p>{t("pages.help.stuck")} <Link href="/contact">{t("pages.contact.title")}</Link>.</p>
    </StaticPage>
  );
}
