import Link from "next/link";
import { pageUser } from "@/server/page-auth";
import { BlockedUsersList } from "@/components/account/BlockedUsersList";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Blocked accounts · ${t("app.name")}` };

export default async function BlockedAccountsPage() {
  await pageUser("/account/blocked");
  return (
    <main className="mx-auto max-w-[680px] px-4 py-6 md:px-6 md:py-10">
      <Link href="/account/profile" className="text-sm font-semibold text-link hover:underline">← Settings</Link>
      <section className="mt-3 rounded-xl border border-border bg-surface p-6">
        <h1 className="text-xl font-bold tracking-tight text-text">Blocked accounts</h1>
        <p className="mt-1 text-sm text-text-muted">People you block can&apos;t follow you. Unblock them here at any time.</p>
        <BlockedUsersList />
      </section>
    </main>
  );
}
