import { auth } from "@/server/auth";
import { TokenAction } from "@/components/seller/TokenAction";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("claimemail.title")} · ${t("app.name")}`, referrer: "no-referrer" as const };
}

/** Business-email claim link. Confirming needs the submitting account to be signed in; "This wasn't me" works from the mailbox alone. */
export default async function ClaimEmailVerifyPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const t = await getT();
  const raw = (await searchParams).token;
  const signedIn = !!(await auth())?.user?.id;
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
      <h1 className="text-2xl font-semibold">{t("claimemail.title")}</h1>
      <p className="mt-2">{t("claimemail.lead")}</p>
      <TokenAction urlToken={typeof raw === "string" ? raw : ""} endpoint="/api/claims/email-verify" denyEndpoint="/api/claims/email-verify/deny"
        signInHref={signedIn ? undefined : `/login?callbackUrl=${encodeURIComponent("/claims/email-verify")}`}
        labels={{ confirm: "claimemail.confirm", deny: "claimemail.deny", done: "claimemail.done", denied: "claimemail.denied", invalid: "claimemail.invalid" }} />
    </div>
    </main>
  );
}
