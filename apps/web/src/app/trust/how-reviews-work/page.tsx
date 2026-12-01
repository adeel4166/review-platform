import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.link.howReviewsWork")} · ${t("app.name")}`, description: t("pages.how.metaDescription") };
}

/** EU Omnibus Directive (2019/2161) disclosure: how reviews are obtained, checked and ordered. Linked above every review list. */
export default async function HowReviewsWorkPage() {
  const t = await getT();
  return (
    <StaticPage title={t("pages.link.howReviewsWork")} intro={t("pages.how.intro")}>
      <section>
        <h2>{t("pages.how.who.h2")}</h2>
        <ul>
          <li>{t("pages.how.who.li1")}</li>
          <li>{t("pages.how.who.li2")}</li>
          <li>{t("pages.how.who.li3")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.how.checked.h2")}</h2>
        <ul>
          <li>{t("pages.how.checked.li1")}</li>
          <li>{t("pages.how.checked.li2")}</li>
          <li>{t("pages.how.checked.li3")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.how.verified.h2")}</h2>
        <p>
          {t("pages.how.verified.pre")} <strong>{t("review.verifiedPurchase")}</strong> {t("pages.how.verified.post")} <Link href="/trust/verified-purchases">{t("pages.how.verified.link")}</Link>.
        </p>
      </section>
      <section>
        <h2>{t("pages.how.business.h2")}</h2>
        <ul>
          <li>{t("pages.how.business.li1")}</li>
          <li>{t("pages.how.business.li2")}</li>
          <li>{t("pages.how.business.li3")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.how.order.h2")}</h2>
        <p>{t("pages.how.order.p")}</p>
      </section>
      <section>
        <h2>{t("pages.how.problem.h2")}</h2>
        <p>{t("pages.how.problem.pre")} <Link href="/account/submissions">{t("pages.link.myReviews")}</Link>.</p>
      </section>
    </StaticPage>
  );
}
