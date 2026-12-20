import Link from "next/link";
import { ArrowLeft, Store } from "lucide-react";
import { getT } from "@/i18n/server";

/** Seller Studio top bar: its own brand, a way to switch business, and a clear way back to the public site. No public sidebar, footer or tab bar here. */
export async function StudioTopBar({ userName }: { userName: string | null }) {
  const t = await getT();
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface">
      <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4">
        <Link href="/seller" className="flex items-center gap-2 text-sm font-bold text-text">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary"><Store aria-hidden="true" className="h-4 w-4" /></span>
          <span>{t("studio.brand")}</span>
        </Link>
        <Link href="/seller" className="ms-2 hidden text-sm font-medium text-text-muted hover:text-text sm:inline">{t("studio.switch")}</Link>
        <div className="ms-auto flex items-center gap-3">
          {userName && <span className="hidden max-w-40 truncate text-sm text-text-muted md:inline">{userName}</span>}
          <Link href="/" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-text hover:bg-bg-subtle">
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />{t("studio.exit")}
          </Link>
        </div>
      </div>
    </header>
  );
}
