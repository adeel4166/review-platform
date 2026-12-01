import Link from "next/link";
import { pageUser } from "@/server/page-auth";
import { BlockedUsersList } from "@/components/account/BlockedUsersList";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.blocked.title")} · ${t("app.name")}` };
}

export default async function BlockedAccountsPage() {
  const t = await getT();
  await pageUser("/account/blocked");
  return (
    <main className="mx-auto max-w-[680px] px-4 py-6 md:px-6 md:py-10">
      <Link href="/account/profile" className="text-sm font-semibold text-link hover:underline">← {t("pages.blocked.back")}</Link>
      <section className="mt-3 rounded-xl border border-border bg-surface p-6">
        <h1 className="text-xl font-bold tracking-tight text-text">{t("pages.blocked.title")}</h1>
        <p className="mt-1 text-sm text-text-muted">{t("pages.blocked.intro")}</p>
        <BlockedUsersList />
      </section>
    </main>
  );
}
