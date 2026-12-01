import { getT } from "@/i18n/server";
import { ForgotPasswordForm } from "@/components/PasswordResetForms";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("reset.forgotTitle")} · ${t("app.name")}` };
}

export default async function ForgotPasswordPage() {
  const t = await getT();
  return (
    <main className="mx-auto my-8 max-w-md rounded-xl border border-border bg-surface p-6 shadow-lg md:my-16 md:p-8">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t("reset.forgotTitle")}</h1>
      <p className="mt-2 text-sm text-text-muted">{t("reset.forgotIntro")}</p>
      <ForgotPasswordForm />
    </main>
  );
}
