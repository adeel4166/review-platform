import { cloudinaryDeliveryUrl } from "@rp/core";
import { db } from "@/server/db";
import { pageUser } from "@/server/page-auth";
import { CreatePostComposer } from "@/components/create/CreatePostComposer";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Create · ${t("app.name")}` };

/** Split-screen Instagram / Creator Studio page. Role-guarded via pageUser: signed-out users redirect to /login. */
export default async function CreatePostPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const user = await pageUser("/create");
  const sp = await searchParams;
  const rawMode = sp.mode?.toUpperCase();
  const initialMode = rawMode === "REEL" || rawMode === "REVIEW" ? rawMode : "PHOTO";
  const isStaff = user.role !== "user";

  const [products, sellerMembership, profileRow] = await Promise.all([
    db.product
      .findMany({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, name: true, brandName: true, category: { select: { name: true } } },
      })
      .catch(() => []),
    isStaff
      ? Promise.resolve(null)
      : db.sellerMember.findFirst({ where: { userId: user.id }, select: { sellerId: true } }).catch(() => null),
    db.user.findUnique({ where: { id: user.id }, select: { handle: true, displayName: true, avatarKey: true } }).catch(() => null),
  ]);

  const canCreateProduct = isStaff || !!sellerMembership;
  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  const avatarUrl = profileRow?.avatarKey && cloud ? cloudinaryDeliveryUrl(cloud, profileRow.avatarKey) : null;

  return (
    <main className="mx-auto max-w-[1060px] px-4 py-6 md:px-6 md:py-8">
      <CreatePostComposer
        products={products}
        handle={profileRow?.handle ?? user.handle}
        displayName={profileRow?.displayName ?? "You"}
        avatarUrl={avatarUrl}
        canCreateProduct={canCreateProduct}
        initialMode={initialMode}
      />
    </main>
  );
}
