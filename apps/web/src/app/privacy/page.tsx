import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.privacy.metaTitle")} · ${t("app.name")}` };
}

export default async function PrivacyPage() {
  const t = await getT();
  return (
    <StaticPage title={t("pages.privacy.title")} updated="2026-12-01" intro={t("pages.privacy.intro")}>
      <section>
        <h2>{t("pages.privacy.collect.h2")}</h2>
        <ul>
          <li><strong>{t("pages.privacy.collect.account.label")}</strong> {t("pages.privacy.collect.account.text")}</li>
          <li><strong>{t("pages.privacy.collect.content.label")}</strong> {t("pages.privacy.collect.content.text")}</li>
          <li><strong>{t("pages.privacy.collect.proof.label")}</strong> {t("pages.privacy.collect.proof.text")}</li>
          <li><strong>{t("pages.privacy.collect.security.label")}</strong> {t("pages.privacy.collect.security.text")}</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.privacy.use.h2")}</h2>
        <ul>
          <li>{t("pages.privacy.use.li1")}</li>
          <li>{t("pages.privacy.use.li2")}</li>
          <li>{t("pages.privacy.use.li3")}</li>
          <li>{t("pages.privacy.use.li4")}</li>
        </ul>
        <p className="mt-2">{t("pages.privacy.use.noSell")}</p>
      </section>
      <section>
        <h2>{t("pages.privacy.providers.h2")}</h2>
        <p>{t("pages.privacy.providers.p")}</p>
      </section>
      <section>
        <h2>{t("pages.privacy.cookies.h2")}</h2>
        <p>{t("pages.privacy.cookies.p1")}</p>
        <ul>
          <li>{t("pages.privacy.cookies.li1")}</li>
          <li>{t("pages.privacy.cookies.li2")}</li>
          <li>{t("pages.privacy.cookies.li3")}</li>
          <li>{t("pages.privacy.cookies.li4")}</li>
        </ul>
        <p>{t("pages.privacy.cookies.p2")}</p>
      </section>
      <section>
        <h2>{t("pages.privacy.rights.h2")}</h2>
        <ul>
          <li>{t("pages.privacy.rights.li1")}</li>
          <li>{t("pages.privacy.rights.li2.pre")} <Link href="/account/profile">{t("pages.blocked.back")}</Link>.</li>
          <li>{t("pages.privacy.rights.li3.pre")} <Link href="/account/notifications">{t("notif.h1")}</Link>.</li>
        </ul>
      </section>
      <section>
        <h2>{t("pages.privacy.questions.h2")}</h2>
        <p>{t("pages.privacy.questions.pre")} <Link href="/contact">{t("footer.contact")}</Link>.</p>
      </section>
    </StaticPage>
  );
}
