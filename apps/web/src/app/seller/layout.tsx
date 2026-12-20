import type { ReactNode } from "react";
import type { Metadata } from "next";
import { auth } from "@/server/auth";
import { StudioTopBar } from "@/components/seller/studio/StudioTopBar";

export const dynamic = "force-dynamic";
/** Business pages are private working screens: out of search. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Seller Studio frame: its own top bar. The public app chrome is switched off for /seller (`isChromeless`). */
export default async function SellerAreaLayout({ children }: { children: ReactNode }) {
  const s = await auth();
  return (
    <div className="min-h-dvh bg-bg-subtle">
      <StudioTopBar userName={s?.user?.name ?? null} />
      {children}
    </div>
  );
}
