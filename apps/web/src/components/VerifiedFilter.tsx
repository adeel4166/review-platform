"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

/**
 * 'Verified purchases only' switch (wireframe 02): role=switch, URL-synced (`?verified=1`) so it is shareable and
 * back-button safe. Focus stays on the switch; the result count is announced from the server-rendered live region.
 */
export function VerifiedFilter({ on, href }: { on: boolean; href: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => router.push(href, { scroll: false })}
      className="flex min-h-target w-full items-center justify-between gap-3 text-sm font-semibold text-text">
      {t("product.verifiedOnly")}
      <span aria-hidden="true" className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "justify-end bg-primary" : "justify-start bg-border-strong/50"}`}>
        <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  );
}
