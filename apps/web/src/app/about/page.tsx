import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.about.metaTitle")} · ${t("app.name")}`, description: t("pages.about.metaDescription") };
}

export default async function AboutPage() {
  const t = await getT();
  return (
    <StaticPage title={t("pages.about.title", { app: t("app.name") })} intro={t("pages.about.intro")}>
      <section>
        <h2>{t("pages.about.what.h2")}</h2>
        <p>{t("pages.about.what.p", { app: t("app.name") })}</p>
      </section>
      <section>
        <h2>{t("pages.about.why.h2")}</h2>
        <p>{t("pages.about.why.p")}</p>
      </section>
      <section>
        <h2>{t("pages.about.business.h2")}</h2>
        <p>{t("pages.about.business.p")} <Link href="/sellers/new">{t("pages.about.business.link")}</Link>.</p>
      </section>
      <p><Link href="/trust/how-reviews-work">{t("pages.link.howReviewsWork")}</Link> · <Link href="/help">{t("footer.help")}</Link> · <Link href="/contact">{t("footer.contact")}</Link></p>
    </StaticPage>
  );
}
