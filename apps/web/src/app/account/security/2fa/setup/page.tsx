import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Shield, Smartphone } from "lucide-react";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { TwoFactorSetup } from "@/components/account/TwoFactorSetup";
import { SecurityPreferencesCard } from "@/components/account/SecurityPreferencesCard";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Account Security · ${t("app.name")}` };

/** ApexFans-inspired Security Center: Email Verification Codes, Authenticator App (TOTP), and Active Sessions. */
export default async function TwoFactorSetupPage() {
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
        <Link href="/account/profile" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          <span>Back to settings</span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-subtle text-primary">
            <Shield aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text">Security &amp; Two-Factor</h1>
            <p className="text-sm text-text-muted">Choose how you protect your account — Email verification codes, Authenticator app, or both.</p>
          </div>
        </div>
      </div>

      {/* Card 1 & 3: Email Verification Codes + Active Sessions */}
      <SecurityPreferencesCard
        email={userRow?.email ?? s.user.email ?? ""}
        emailVerified={!!userRow?.emailVerifiedAt}
      />

      {/* Card 2: Authenticator App (TOTP) */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-start gap-3.5 border-b border-border pb-4">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary">
            <Smartphone aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-text">Authenticator app (TOTP)</h2>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${totpEnabled ? "bg-success-bg text-success" : "bg-bg-subtle text-text-muted"}`}>
                {totpEnabled ? "Enabled" : "Optional"}
              </span>
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Use Google Authenticator, Authy, or 1Password to generate 6-digit login codes. Turn on or off anytime.
            </p>
          </div>
        </div>

        <TwoFactorSetup initiallyEnabled={totpEnabled} roleBanner={staff || !!member} />
      </section>
    </main>
  );
}
