import Link from "next/link";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const metadata = { title: `Help · ${t("app.name")}`, description: "Answers to common questions about reviews, accounts and businesses." };

const FAQ: { q: string; a: React.ReactNode }[] = [
  { q: "Why isn't my review showing yet?", a: <>Every review is moderated first. You can see its status in <Link href="/account/submissions">My Reviews</Link>.</> },
  { q: "How do I get the Verified purchase label?", a: <>After writing a review, add a receipt, order confirmation or order number from the product page. A moderator checks it; personal details are masked. <Link href="/trust/verified-purchases">Details</Link>.</> },
  { q: "I received the product for free. Can I still review it?", a: <>Yes, but choose the matching option under &quot;Did you get anything for this review?&quot;. A disclosure label is shown on your review.</> },
  { q: "Why can't I review a product?", a: <>You can review each product once, and never a product sold by a business you belong to.</> },
  { q: "My content was removed. What can I do?", a: <>Open the decision in <Link href="/account/submissions">My Reviews</Link> to see the reason and appeal it.</> },
  { q: "I forgot my password.", a: <>Use <Link href="/forgot-password">Forgot password</Link> on the sign-in page; we email you a link that works for one hour.</> },
  { q: "How do I block someone?", a: <>Open their profile and choose Block. Manage blocked accounts in <Link href="/account/blocked">Settings</Link>.</> },
  { q: "How do I list my business?", a: <>Go to <Link href="/sellers/new">Set up a business</Link>. New listings from businesses that are not verified yet are checked by our team before they go live.</> },
  { q: "Can a business remove bad reviews?", a: <>No. Businesses can reply and report rule-breaking reviews, but cannot edit, hide or delete them. <Link href="/trust/how-reviews-work">How reviews work</Link>.</> },
  { q: "How do I get a copy of my data or delete my account?", a: <>Both are in <Link href="/account/profile">Settings</Link>: &quot;Download my data&quot; and &quot;Delete account&quot;.</> },
];

export default function HelpPage() {
  return (
    <StaticPage title="Help" intro="Quick answers to the most common questions.">
      {FAQ.map((f) => (
        <section key={f.q}>
          <h2>{f.q}</h2>
          <p className="mt-1">{f.a}</p>
        </section>
      ))}
      <p>Still stuck? <Link href="/contact">Contact us</Link>.</p>
    </StaticPage>
  );
}
