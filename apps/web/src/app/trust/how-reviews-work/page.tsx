import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const metadata = { title: `How reviews work · ${t("app.name")}`, description: "How reviews are collected, checked, moderated and shown on Review Platform." };

/** EU Omnibus Directive (2019/2161) disclosure: how reviews are obtained, checked and ordered. Linked above every review list. */
export default function HowReviewsWorkPage() {
  return (
    <StaticPage title="How reviews work" intro="Everything shoppers should know about where our reviews come from and how we check them.">
      <section>
        <h2>Who can write a review</h2>
        <ul>
          <li>Anyone with a confirmed account can review a product once.</li>
          <li>Businesses, their team members and whoever listed a product can never review it. They can only reply publicly.</li>
          <li>Anything received for a review (a free product, a discount, a payment) must be disclosed. Those reviews carry a visible label.</li>
        </ul>
      </section>
      <section>
        <h2>How every review is checked</h2>
        <ul>
          <li>Every new or edited review goes into moderation before it is published: automated checks first, then a person when needed.</li>
          <li>We remove reviews that are fake, paid for without disclosure, off-topic, abusive or that contain personal data.</li>
          <li>Ratings from removed or held reviews do not count towards a product&apos;s score.</li>
        </ul>
      </section>
      <section>
        <h2>The Verified purchase label</h2>
        <p>
          A review shows <strong>Verified purchase</strong> only after a moderator has checked a receipt, order confirmation or marketplace order
          for that product. Software never grants the label on its own. Reviews without it are still moderated; they just have no proof of
          purchase. <Link href="/trust/verified-purchases">More about verified purchases</Link>.
        </p>
      </section>
      <section>
        <h2>What businesses can and cannot do</h2>
        <ul>
          <li>Businesses can reply to reviews and report a review they believe breaks the rules.</li>
          <li>They cannot edit, hide or delete reviews, and they cannot pay to remove negative ones.</li>
          <li>Once a product has reviews, the business cannot rename or withdraw it to hide them.</li>
        </ul>
      </section>
      <section>
        <h2>How reviews are ordered</h2>
        <p>Reviews are shown newest first. You can filter to verified purchases only. No business can pay to change the order.</p>
      </section>
      <section>
        <h2>Spotted a problem?</h2>
        <p>Use the Report button on any review, reply or post. If your own content was removed you can appeal from <Link href="/account/submissions">My Reviews</Link>.</p>
      </section>
    </StaticPage>
  );
}
