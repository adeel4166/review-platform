import { t } from "@/i18n/en";
import { ForgotPasswordForm } from "@/components/PasswordResetForms";

export const metadata = { title: `${t("reset.forgotTitle")} · ${t("app.name")}` };

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto my-8 max-w-md rounded-xl border border-border bg-surface p-6 shadow-lg md:my-16 md:p-8">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t("reset.forgotTitle")}</h1>
      <p className="mt-2 text-sm text-text-muted">{t("reset.forgotIntro")}</p>
      <ForgotPasswordForm />
    </main>
  );
}
