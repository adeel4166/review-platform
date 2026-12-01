import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.terms.title")} · ${t("app.name")}` };
}

export default async function TermsPage() {
  const t = await getT();
  return (
    <StaticPage title={t("pages.terms.title")} updated="2026-12-01" intro={t("pages.terms.intro", { app: t("app.name") })}>
      <section>
        <h2>{t("pages.terms.account.h2")}</h2>
        <ul>
          <li>{t("pages.terms.account.li1")}</li>
          <li>{t("pages.terms.account.li2")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.terms.writing.h2")}</h2>
        <ul>
          <li>{t("pages.terms.writing.li1")}</li>
          <li>{t("pages.terms.writing.li2")}</li>
          <li>{t("pages.terms.writing.li3")}</li>
          <li>{t("pages.terms.writing.li4")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.terms.content.h2")}</h2>
        <p>{t("pages.terms.content.pre")} <Link href="/trust/how-reviews-work">{t("pages.link.howReviewsWork")}</Link> {t("pages.terms.content.post")}</p>
      </section>
      <section>
        <h2>{t("pages.terms.business.h2")}</h2>
        <ul>
          <li>{t("pages.terms.business.li1")}</li>
          <li>{t("pages.terms.business.li2")}</li>
          <li>{t("pages.terms.business.li3")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.terms.yours.h2")}</h2>
        <p>{t("pages.terms.yours.p")}</p>
      </section>
      <section>
        <h2>{t("pages.terms.enforcement.h2")}</h2>
        <p>{t("pages.terms.enforcement.pre")} <Link href="/account/submissions">{t("pages.link.myReviews")}</Link>.</p>
      </section>
      <section>
        <h2>{t("pages.terms.links.h2")}</h2>
        <p>{t("pages.terms.links.p")}</p>
      </section>
      <section>
        <h2>{t("pages.terms.changes.h2")}</h2>
        <p>{t("pages.terms.changes.pre")} <Link href="/privacy">{t("pages.privacy.title")}</Link>.</p>
      </section>
    </StaticPage>
  );
}
