import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("footer.contact")} · ${t("app.name")}` };
}
export const dynamic = "force-dynamic";

/** The support address comes from env (SUPPORT_EMAIL) so no placeholder address is ever shown to users. */
export default async function ContactPage() {
  const t = await getT();
  const email = process.env.SUPPORT_EMAIL?.trim();
  return (
    <StaticPage title={t("pages.contact.title")} intro={t("pages.contact.intro")}>
      <section>
        <h2>{t("pages.contact.report.h2")}</h2>
        <p>{t("pages.contact.report.p")}</p>
      </section>
      <section>
        <h2>{t("pages.contact.removed.h2")}</h2>
        <p>{t("pages.contact.removed.pre")} <Link href="/account/submissions">{t("pages.link.myReviews")}</Link> {t("pages.contact.removed.post")}</p>
      </section>
      <section>
        <h2>{t("pages.contact.business.h2")}</h2>
        <p>{t("pages.contact.business.pre")} <Link href="/seller">{t("pages.link.sellerHub")}</Link>.</p>
      </section>
      <section>
        <h2>{t("pages.contact.else.h2")}</h2>
        {email ? <p>{t("pages.contact.else.emailPre")} <a href={`mailto:${email}`}>{email}</a>. {t("pages.contact.else.emailPost")}</p> : <p>{t("pages.contact.else.helpPre")} <Link href="/help">{t("pages.contact.else.helpLink")}</Link> {t("pages.contact.else.helpPost")}</p>}
      </section>
    </StaticPage>
  );
}
