import Link from "next/link";
import { NoticeForm } from "@/components/NoticeForm";
import { StaticPage } from "@/components/StaticPage";
import { turnstileSiteKey } from "@/server/turnstile";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.report.title")} · ${t("app.name")}` };
}
export const dynamic = "force-dynamic";

/** Public notice-and-action form (DSA Art. 16). Prefills the link when opened as /report-content?url=… */
export default async function ReportContentPage({ searchParams }: { searchParams: Promise<{ url?: string | string[] }> }) {
  const t = await getT();
  const raw = (await searchParams).url;
  const initialUrl = typeof raw === "string" ? raw.slice(0, 500) : "";
  return (
    <StaticPage title={t("pages.report.title")} intro={t("pages.report.intro")}>
      <section>
        <p>
          {t("pages.report.p.pre")} <Link href="/transparency">{t("footer.transparency")}</Link> {t("pages.report.p.post")}
        </p>
      </section>
      <section>
        <NoticeForm initialUrl={initialUrl} captchaSiteKey={turnstileSiteKey()} />
      </section>
    </StaticPage>
  );
}
