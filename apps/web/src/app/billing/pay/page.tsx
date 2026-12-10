import Link from "next/link";
import { paddleConfig } from "@/server/billing/paddle";
import { PaddlePayLink } from "@/components/seller/PaddlePayLink";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("billing.pay.title")} · ${t("app.name")}`, robots: { index: false, follow: false } };
}

/**
 * Paddle "Default payment link" (Paddle -> Checkout -> Checkout settings): Paddle's emails (update card, pay an invoice, failed
 * renewal) link here as `/billing/pay?_ptxn=txn_...`. Paddle.js reads `_ptxn` and opens the checkout for that transaction.
 * No sign-in needed: the transaction id itself is what Paddle checks.
 */
export default async function PaddlePayPage() {
  const t = await getT();
  const cfg = paddleConfig();
  return (
    <main className="mx-auto max-w-[640px] space-y-4 px-4 py-10 md:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-text">{t("billing.pay.title")}</h1>
      {cfg ? <PaddlePayLink environment={cfg.env} clientToken={cfg.clientToken} /> : <p className="text-sm text-text-muted">{t("billing.unavailable")}</p>}
      <p className="text-xs text-text-muted">{t("billing.note")}</p>
      <Link href="/seller" className="text-sm font-semibold text-link hover:underline">{t("billing.openHub")}</Link>
    </main>
  );
}
