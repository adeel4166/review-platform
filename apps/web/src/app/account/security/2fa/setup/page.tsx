import { redirect } from "next/navigation";
import { Shield, Smartphone } from "lucide-react";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { TwoFactorSetup } from "@/components/account/TwoFactorSetup";
import { SecurityPreferencesCard } from "@/components/account/SecurityPreferencesCard";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.security.metaTitle")} · ${t("app.name")}` };
}

/** ApexFans-inspired Security Center: Email Verification Codes, Authenticator App (TOTP), and Active Sessions. */
export default async function TwoFactorSetupPage() {
  const t = await getT();
  const s = await auth();
  if (!s?.user?.id) redirect("/login?callbackUrl=/account/security/2fa/setup");
  const [userRow, totpRow, member] = await Promise.all([
    db.user.findUnique({ where: { id: s.user.id }, select: { email: true, emailVerifiedAt: true } }),
    db.twoFactorTotp.findUnique({ where: { userId: s.user.id }, select: { confirmedAt: true } }),
    db.sellerMember.findFirst({ where: { userId: s.user.id, role: { in: ["OWNER", "MANAGER"] } }, select: { userId: true } }),
  ]);
  const staff = s.user.role === "admin" || s.user.role === "super_admin";
  const totpEnabled = !!totpRow?.confirmedAt;

  return (
    <main className="mx-auto max-w-[820px] space-y-6 px-4 py-6 md:px-6 md:py-10">
      <div>
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-subtle text-link">
            <Shield aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text">{t("pages.security.h1")}</h1>
            <p className="text-sm text-text-muted">{t("pages.security.intro")}</p>
          </div>
        </div>
      </div>

      {/* Card 1 & 3: Email Verification Codes + Active Sessions */}
      <SecurityPreferencesCard
        email={userRow?.email ?? s.user.email ?? ""}
        emailVerified={!!userRow?.emailVerifiedAt}
      />

      {/* Card 2: Authenticator App (TOTP) */}
      <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-start gap-3.5 border-b border-border pb-4">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-link">
            <Smartphone aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-text">{t("pages.security.totp.h2")}</h2>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${totpEnabled ? "bg-success-bg text-success" : "bg-bg-subtle text-text-muted"}`}>
                {totpEnabled ? t("pages.security.totp.enabled") : t("pages.security.totp.optional")}
              </span>
            </div>
            <p className="mt-1 text-xs text-text-muted">
              {t("pages.security.totp.body")}
            </p>
          </div>
        </div>

        <TwoFactorSetup initiallyEnabled={totpEnabled} roleBanner={staff || !!member} />
      </section>
    </main>
  );
}
