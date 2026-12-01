import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const metadata = { title: `Terms of use · ${t("app.name")}` };

export default function TermsPage() {
  return (
    <StaticPage title="Terms of use" updated="2026-12-01" intro={`The rules for using ${t("app.name")}. By creating an account you agree to them.`}>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>Give accurate information and keep your password safe. You are responsible for activity on your account.</li>
          <li>One person, one account. Accounts used to manipulate reviews or votes are closed.</li>
        </ul>
      </section>
      <section>
        <h2>Writing reviews</h2>
        <ul>
          <li>Review only products you have actually used, and describe your own experience honestly.</li>
          <li>Disclose anything you received for a review: a free product, a discount, a payment or any other benefit.</li>
          <li>Do not review products from a business you own, work for or are paid by, and do not review competitors.</li>
          <li>No buying, selling or trading reviews, votes or followers.</li>
        </ul>
      </section>
      <section>
        <h2>Content rules</h2>
        <p>No hate, harassment, threats, sexual content, illegal content, spam, personal data of others, or content you do not have the rights to. Read <Link href="/trust/how-reviews-work">How reviews work</Link> for how we moderate.</p>
      </section>
      <section>
        <h2>Businesses</h2>
        <ul>
          <li>Listings must describe real products, with accurate names, photos and links to where they are sold.</li>
          <li>Businesses may reply to and report reviews, but must not offer rewards for positive reviews, pressure reviewers, or try to hide negative reviews.</li>
          <li>Prices shown are snapshots provided by the business or store; the store&apos;s own page is always the current price.</li>
        </ul>
      </section>
      <section>
        <h2>Your content</h2>
        <p>You keep ownership of what you post. You allow us to display, store and moderate it on the platform and to show excerpts (for example review summaries) in connection with the product.</p>
      </section>
      <section>
        <h2>Enforcement and appeals</h2>
        <p>We may remove content or restrict accounts that break these rules. You will see the reason and can appeal from <Link href="/account/submissions">My Reviews</Link>.</p>
      </section>
      <section>
        <h2>Links and purchases</h2>
        <p>Buy links take you to other stores. We are not the seller and are not responsible for the purchase. Some links may earn us a commission; this is always disclosed and never affects reviews or ratings.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>We will update this page when the rules change and show the date above. See also our <Link href="/privacy">Privacy policy</Link>.</p>
      </section>
    </StaticPage>
  );
}
