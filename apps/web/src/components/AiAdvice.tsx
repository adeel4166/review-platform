import { headers } from "next/headers";
import { db } from "@/server/db";
import { compareAdvice } from "@/server/compare-advice";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { getT } from "@/i18n/server";

/** AI's plain-words advice; streams in so the table never waits for it. */
export async function AiAdvice({ items }: { items: Parameters<typeof compareAdvice>[1] }) {
  const t = await getT();
  const request = new Request("http://internal/compare", { headers: await headers() });
  const advice = await compareAdvice(db, items, { allow: () => limitStoreSearch(hashIp(ipOf(request))) }).catch(() => null);
  if (!advice) return null;
  return (
    <section aria-labelledby="ai-h" className="mt-4 rounded-lg bg-surface p-4 shadow-sm md:p-5">
      <h2 id="ai-h" className="text-lg font-bold text-text">{t("cmp.ai")}</h2>
      <p className="mt-1 text-sm text-text">{advice.summary}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((i) => advice.pickIf[i.id] ? <li key={i.id} className="rounded-md border border-border p-3 text-sm"><span className="line-clamp-2 font-semibold text-text">{i.name}</span>{advice.pickIf[i.id]}</li> : null)}
      </ul>
      <p className="mt-2 text-xs text-text-muted">{t("cmp.ai.note")}</p>
    </section>
  );
}
