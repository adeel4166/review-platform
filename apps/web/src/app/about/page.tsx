import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const metadata = { title: `About · ${t("app.name")}`, description: "Review Platform: honest, moderated product reviews from real buyers." };

export default function AboutPage() {
  return (
    <StaticPage title={`About ${t("app.name")}`} intro="Ask real buyers before you buy.">
      <section>
        <h2>What we do</h2>
        <p>
          {t("app.name")} is a community where shoppers share honest reviews, photos and short videos of products they have used. Every review
          is moderated, and reviews backed by a checked proof of purchase are marked as verified.
        </p>
      </section>
      <section>
        <h2>Why it matters</h2>
        <p>Fake and paid reviews make it hard to know what to trust. We keep businesses and reviewers separate, require disclosure of anything given for a review, and show how every review was checked.</p>
      </section>
      <section>
        <h2>For businesses</h2>
        <p>Businesses can list products with a link to their store, reply to customers and invite them to review. <Link href="/sellers/new">Set up your business</Link>.</p>
      </section>
      <p><Link href="/trust/how-reviews-work">How reviews work</Link> · <Link href="/help">Help</Link> · <Link href="/contact">Contact</Link></p>
    </StaticPage>
  );
}
