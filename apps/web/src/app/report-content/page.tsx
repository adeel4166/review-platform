import Link from "next/link";
import { NoticeForm } from "@/components/NoticeForm";
import { StaticPage } from "@/components/StaticPage";
import { turnstileSiteKey } from "@/server/turnstile";
import { t } from "@/i18n/en";

export const metadata = { title: `Report illegal content · ${t("app.name")}` };
export const dynamic = "force-dynamic";

/** Public notice-and-action form (DSA Art. 16). Prefills the link when opened as /report-content?url=… */
export default async function ReportContentPage({ searchParams }: { searchParams: Promise<{ url?: string | string[] }> }) {
  const raw = (await searchParams).url;
  const initialUrl = typeof raw === "string" ? raw.slice(0, 500) : "";
  return (
    <StaticPage title="Report illegal content" intro="Tell us about content on this site that you believe is illegal. You do not need an account.">
      <section>
        <p>
          For spam, fake reviews or rude comments, the quickest way is the Report button on the item itself. Use this form for content that breaks the
          law, for example someone else&apos;s private data, copyright infringement, fraud or threats. We look at every notice, decide without undue delay,
          and tell the person who posted the content why if we remove it. See <Link href="/transparency">Transparency</Link> for how moderation works.
        </p>
      </section>
      <section>
        <NoticeForm initialUrl={initialUrl} captchaSiteKey={turnstileSiteKey()} />
      </section>
    </StaticPage>
  );
}
