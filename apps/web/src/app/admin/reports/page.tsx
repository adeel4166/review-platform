import Link from "next/link";
import { db } from "@/server/db";
import { listReportedContent } from "@/server/admin/reports";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, fmtDate } from "@/components/admin/console/ui";
import { ReportDecision } from "@/components/admin/console/Moderate";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reported reviews · Admin" };

const REASON: Record<string, string> = {
  SPAM: "Spam", FAKE_OR_MISLEADING: "Fake or misleading", OFFENSIVE: "Offensive", HARASSMENT: "Harassment",
  PERSONAL_INFORMATION: "Personal information", CONFLICT_OF_INTEREST: "Conflict of interest", OTHER: "Other",
};

export default async function ReportedPage() {
  await pageStaff("/admin/reports");
  const items = await listReportedContent(db);
  return (
    <Page title="Reported reviews" intro="People pressed Report on these. Read it, then keep it or delete it. Reported posts and comments are under Posts & reports.">
      {!items.length && <Card><p className="py-6 text-center text-sm text-text-muted">Nothing is reported right now.</p></Card>}
      {items.map((c) => {
        const author = c.review?.author ?? c.sellerReply?.author;
        return (
          <Card key={c.id} title={c.review ? "Review" : "Business reply"}>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
              <div>
                {c.review && (
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-bold text-warning" aria-label={`${c.review.rating} of 5 stars`}>{"★".repeat(c.review.rating)}{"☆".repeat(5 - c.review.rating)}</span>
                    <span className="font-semibold">{c.review.title}</span>
                  </p>
                )}
                <p className="mt-2 whitespace-pre-wrap break-words text-sm">{c.review?.body ?? c.sellerReply?.body}</p>
                <p className="mt-2 text-xs text-text-muted">
                  {author && <>by <Link href={`/admin/users/${author.id}`} className="text-link">{author.displayName}</Link></>}
                  {c.review && <> · on <Link href={`/products/${c.review.product.slug}`} className="text-link">{c.review.product.name}</Link></>}
                  {c.sellerReply && <> · for <Link href={`/admin/sellers/${c.sellerReply.seller.id}`} className="text-link">{c.sellerReply.seller.name}</Link></>}
                </p>
              </div>
              <div className="space-y-3">
                <div className="rounded-md bg-bg-subtle p-3 text-sm">
                  <p className="font-semibold">Why it was reported ({c.reports.length})</p>
                  <ul className="mt-1 space-y-1">
                    {c.reports.map((r) => (
                      <li key={r.id}>{REASON[r.reason] ?? r.reason} <span className="text-xs text-text-muted">{fmtDate(r.createdAt)}</span>
                        {r.details && <span className="block text-text-muted">{r.details}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
                <ReportDecision caseId={c.id} />
              </div>
            </div>
          </Card>
        );
      })}
    </Page>
  );
}
