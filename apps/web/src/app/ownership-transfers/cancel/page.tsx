import { TokenAction } from "@/components/seller/TokenAction";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("own.link.title")} · ${t("app.name")}`, referrer: "no-referrer" as const };
}

/** Cancel link from the notification email. No sign-in: the unused token is the credential (T6). */
export default async function CancelByLinkPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const t = await getT();
  const raw = (await searchParams).token;
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
      <h1 className="text-2xl font-semibold">{t("own.link.title")}</h1>
      <p className="mt-2">{t("own.link.lead")}</p>
      <TokenAction urlToken={typeof raw === "string" ? raw : ""} endpoint="/api/ownership-transfers/cancel-by-link"
        labels={{ confirm: "own.link.confirm", done: "own.link.done", invalid: "own.link.invalid" }} />
    </div>
    </main>
  );
}
