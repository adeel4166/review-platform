import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const metadata = { title: `Privacy · ${t("app.name")}` };

export default function PrivacyPage() {
  return (
    <StaticPage title="Privacy policy" updated="2026-12-01" intro="What we collect, why, and the choices you have.">
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Account:</strong> email address, display name, username, password (stored only as a secure hash) and optional profile details.</li>
          <li><strong>Your content:</strong> reviews, posts, comments, photos and videos you publish, and the votes and follows you make.</li>
          <li><strong>Proof of purchase:</strong> files or order numbers you choose to submit. Personal details are masked automatically; moderators see only the masked copy and the original is deleted once a decision is made.</li>
          <li><strong>Security data:</strong> sign-in sessions and a one-way hash of your IP address, used to stop spam, fake votes and account abuse.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <ul>
          <li>To run your account and show your public content.</li>
          <li>To moderate content, using automated checks and human moderators.</li>
          <li>To keep the platform safe: rate limits, fraud and fake-review detection, and security alerts.</li>
          <li>To send emails you need (account confirmation, password reset, decisions on your content) and notifications you opt into.</li>
        </ul>
        <p className="mt-2">We do not sell your personal data and we do not show third-party advertising based on it.</p>
      </section>
      <section>
        <h2>Service providers</h2>
        <p>We use trusted providers to host images and videos, send email and run automated moderation and text tools. They process data only to provide those services to us.</p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>We use only what the site needs to work, so we do not show a consent banner:</p>
        <ul>
          <li>Sign-in cookies that keep you logged in and protect forms against cross-site attacks (deleted when you sign out or they expire).</li>
          <li>Storage in your own browser for things you asked for: your recent searches and the reviews you saved on this device. You can clear it in your browser settings.</li>
          <li>When it is switched on, a bot check from Cloudflare Turnstile on sign-up and posting forms, used only to stop automated abuse.</li>
        </ul>
        <p>We do not use advertising, analytics or social-media tracking cookies. If we ever add any, we will ask for your consent first and let you refuse as easily as you accept.</p>
      </section>
      <section>
        <h2>Your choices and rights</h2>
        <ul>
          <li>Edit your profile and content at any time.</li>
          <li>Download a copy of your data or delete your account from <Link href="/account/profile">Settings</Link>.</li>
          <li>Choose which notifications you receive in <Link href="/account/notifications">Notifications</Link>.</li>
        </ul>
      </section>
      <section>
        <h2>Questions</h2>
        <p>See <Link href="/contact">Contact</Link>.</p>
      </section>
    </StaticPage>
  );
}
