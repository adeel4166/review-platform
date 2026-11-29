import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { db } from "@/server/db";
import { t } from "@/i18n/en";
import { clock } from "@/server/m6-routes";
import { listMyCases } from "@/server/m6-ui";
import { pageUser } from "@/server/page-auth";
import { dateText } from "@/components/appeals/format";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("submissions.h1")} · ${t("app.name")}` };

/** The author's own submissions with their moderation status ("Under review", hold expiry, decision links). */
export default async function SubmissionsPage() {
  const user = await pageUser("/account/submissions");
  const { items } = await listMyCases(db, user.id, clock.now());
  return (
    <main className="mx-auto max-w-[680px] px-4 py-6 md:px-6 md:py-10">
      <Link href="/account/profile" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        <span>Settings</span>
      </Link>
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h1 className="text-xl font-bold tracking-tight text-text">{t("submissions.h1")}</h1>
        {items.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">{t("submissions.empty")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/decisions/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-bg-subtle">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-text">{c.title}</h2>
                    <p data-testid="submission-status" className="mt-0.5 text-xs text-text-muted">
                      {t(`submissions.status.${c.kind}`)}{c.holdExpiresAt ? ` · ${t("notice.holdUntil", { date: dateText(c.holdExpiresAt) })}` : ""}
                    </p>
                  </div>
                  <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
