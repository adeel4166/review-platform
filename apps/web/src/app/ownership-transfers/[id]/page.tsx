import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { TransferResponse } from "@/components/seller/TransferResponse";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("own.page.title")} · ${t("app.name")}`, referrer: "no-referrer" as const };
}

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  if (!(await auth())?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/ownership-transfers/${id}`)}`);
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
      <h1 className="text-2xl font-semibold">{t("own.page.title")}</h1>
      <p className="mt-2">{t("own.page.lead")}</p>
      <TransferResponse id={id} />
    </div>
    </main>
  );
}
