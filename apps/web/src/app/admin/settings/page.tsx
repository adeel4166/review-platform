import { db } from "@/server/db";
import { readSiteSettings } from "@/server/admin/settings";
import { pageStaff } from "@/server/page-auth";
import { Page } from "@/components/admin/console/ui";
import { SettingsForm } from "@/components/admin/console/SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Site settings · Admin" };

/** Switches that take effect without a deploy (within ~30 seconds on every server). */
export default async function SettingsPage() {
  await pageStaff("/admin/settings");
  return (
    <Page title="Site settings" intro="Changes apply within about 30 seconds, need a fresh sign-in check, and are written to the audit log. Secrets (API keys, payment keys) stay in the server environment, never here.">
      <SettingsForm initial={await readSiteSettings(db)} />
    </Page>
  );
}
