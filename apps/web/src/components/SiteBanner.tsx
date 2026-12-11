import { Info, TriangleAlert } from "lucide-react";
import { db } from "@/server/db";
import { siteSettings } from "@/server/admin/settings";

/** Site-wide banner set by an admin (Admin → Settings), e.g. maintenance notices. Text is shown as written. */
export async function SiteBanner() {
  const { banner } = await siteSettings(db);
  if (!banner) return null;
  const warn = banner.tone === "warning";
  const Icon = warn ? TriangleAlert : Info;
  return (
    <div role="status" className={`border-b px-4 py-2 text-sm ${warn ? "border-warning/30 bg-warning/10 text-text" : "border-primary/20 bg-primary-subtle text-text"}`}>
      <p className="mx-auto flex max-w-[90rem] items-start gap-2"><Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{banner.text}</p>
    </div>
  );
}
