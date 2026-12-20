import { cloudinaryDeliveryUrl } from "@rp/core";
import { turnstileSiteKey } from "@/server/turnstile";
import { db } from "@/server/db";
import { pageUser } from "@/server/page-auth";
import { CreatePostComposer } from "@/components/create/CreatePostComposer";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.create.title")} · ${t("app.name")}` };
}

/** Split-screen Instagram / Creator Studio page. Role-guarded via pageUser: signed-out users redirect to /login. */
export default async function CreatePostPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const t = await getT();
  const user = await pageUser("/create");
  const sp = await searchParams;
  const rawMode = sp.mode?.toUpperCase();
  const initialMode = rawMode === "REEL" || rawMode === "REVIEW" ? rawMode : "PHOTO";

  const [products, profileRow] = await Promise.all([
    db.product
      .findMany({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, slug: true, name: true, brandName: true, category: { select: { name: true } } },
      })
      .catch(() => []),
    db.user.findUnique({ where: { id: user.id }, select: { handle: true, displayName: true, avatarKey: true } }).catch(() => null),
  ]);

  // Reviews attach only to existing catalog products; sellers list new products from their Seller Hub (moderated there).
  const canCreateProduct = false;
  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  const avatarUrl = profileRow?.avatarKey && cloud ? cloudinaryDeliveryUrl(cloud, profileRow.avatarKey) : null;

  return (
    <main className="mx-auto max-w-[1060px] px-4 py-6 md:px-6 md:py-8">
      <CreatePostComposer
        products={products}
        handle={profileRow?.handle ?? user.handle}
        displayName={profileRow?.displayName ?? t("pages.create.you")}
        avatarUrl={avatarUrl}
        canCreateProduct={canCreateProduct}
        initialMode={initialMode}
        captchaSiteKey={turnstileSiteKey()}
      />
    </main>
  );
}
