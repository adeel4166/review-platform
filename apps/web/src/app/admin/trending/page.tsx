import { db } from "@/server/db";
import { pageStaff } from "@/server/page-auth";
import { Page } from "@/components/admin/console/ui";
import { Trending } from "@/components/admin/console/Trending";
import { listCategories } from "@/server/trending/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trending · Admin" };

/** Amazon best sellers for the admin to pick from and send to bulk import. */
export default async function TrendingPage() {
  await pageStaff("/admin/trending");
  return (
    <Page title="Trending products" intro="Pick a category, tick the products you want and send them to bulk import. Nothing is published until you check the drafts there. Lists come from amazon.com; a refresh uses ScraperAPI credits.">
      <Trending initial={await listCategories(db)} />
    </Page>
  );
}
