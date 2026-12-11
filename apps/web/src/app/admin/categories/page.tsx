import { db } from "@/server/db";
import { listCategories } from "@/server/admin/catalog";
import { pageStaff } from "@/server/page-auth";
import { Page } from "@/components/admin/console/ui";
import { CategoryManager } from "@/components/admin/console/CategoryManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Categories · Admin" };

export default async function CategoriesPage() {
  await pageStaff("/admin/categories");
  const cats = await listCategories(db);
  return (
    <Page title="Categories" intro="The catalogue tree shown in browse, search and the app. Lower position numbers come first. A category with products can only be deleted after choosing where its products go.">
      <CategoryManager categories={cats} />
    </Page>
  );
}
