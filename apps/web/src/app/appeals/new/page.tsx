import { db } from "@/server/db";
import { getT } from "@/i18n/server";
import { clock } from "@/server/m6-routes";
import { getDecisionNotice } from "@/server/m6-ui";
import { pageUser } from "@/server/page-auth";
import { AppealForm } from "@/components/appeals/AppealForm";
import { dateText } from "@/components/appeals/format";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("appeal.new.h1")} · ${t("app.name")}` };
}

export default async function NewAppealPage({ searchParams }: { searchParams: Promise<{ decision?: string }> }) {
  const t = await getT();
  const { decision } = await searchParams;
  const user = await pageUser(`/appeals/new?decision=${decision ?? ""}`);
  let n;
  try { n = decision ? await getDecisionNotice(db, user.id, decision, clock.now()) : null; } catch { n = null; }
  return (
    <main className="mx-auto max-w-reading px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t("appeal.new.h1")}</h1>
      {!n || !n.canAppeal ? <p className="mt-3" role="status">{t("appeal.unavailable")}</p> : (
        <AppealForm caseId={n.id} summary={t("appeal.summary.text", { title: n.title ?? t("notice.reply"), date: dateText(n.decidedAt), reason: n.notReviewedInTime ? t("notice.notReviewedInTime") : n.publicReason ?? t("notice.noReason") })} />
      )}
    </main>
  );
}
