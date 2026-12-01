import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const metadata = { title: `Contact · ${t("app.name")}` };
export const dynamic = "force-dynamic";

/** The support address comes from env (SUPPORT_EMAIL) so no placeholder address is ever shown to users. */
export default function ContactPage() {
  const email = process.env.SUPPORT_EMAIL?.trim();
  return (
    <StaticPage title="Contact us" intro="The fastest way to get help depends on what you need.">
      <section>
        <h2>Report a review, reply or post</h2>
        <p>Use the Report button on the item itself. It goes straight to our moderation team with the right context.</p>
      </section>
      <section>
        <h2>Your content was removed</h2>
        <p>Open the decision in <Link href="/account/submissions">My Reviews</Link> and choose Appeal.</p>
      </section>
      <section>
        <h2>Business questions</h2>
        <p>Manage listings, replies and verification from the <Link href="/seller">Seller Hub</Link>.</p>
      </section>
      <section>
        <h2>Anything else</h2>
        {email ? <p>Email us at <a href={`mailto:${email}`}>{email}</a>. We usually reply within two working days.</p> : <p>See the <Link href="/help">Help page</Link> for answers to common questions.</p>}
      </section>
    </StaticPage>
  );
}
