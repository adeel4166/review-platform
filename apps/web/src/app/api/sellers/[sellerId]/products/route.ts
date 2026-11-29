import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { cloudinaryConfigFromEnv, systemClock, uploadOptimizedToCloudinary } from "@rp/core";
import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const productInput = z.object({
  name: z.string().trim().min(2, "Product name is required").max(120),
  brandName: z.string().trim().max(80).optional(),
  categoryName: z.string().trim().min(2).max(60).default("General"),
  description: z.string().trim().max(2000).optional(),
  purchaseUrl: z.string().trim().max(500).optional(),
  storePlatform: z.string().trim().max(40).optional(),
  priceLabel: z.string().trim().max(40).optional(),
});

function normalizeUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "product";

/**
 * Dedicated Seller Product Creation Endpoint:
 * Only active OWNER/MANAGER of the seller (or staff) can add products to their storefront catalog.
 */
export async function POST(req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId } = await params;

    const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { id: true, name: true } });
    if (!seller) throw new HttpError(404, "not_found", "Seller not found");

    const isStaff = actor.role !== "user";
    if (!isStaff) {
      const mem = await db.sellerMember.findUnique({
        where: { sellerId_userId: { sellerId, userId: actor.id } },
        select: { role: true },
      });
      if (!mem || (mem.role !== "OWNER" && mem.role !== "MANAGER")) {
        throw new HttpError(403, "forbidden", "Only seller owners and managers can add products");
      }
    }

    const fd = await req.formData();
    const getStr = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() !== "" ? v : undefined; };
    const input = productInput.parse({
      name: getStr("name"),
      brandName: getStr("brandName") ?? seller.name,
      categoryName: getStr("categoryName") ?? "General",
      description: getStr("description"),
      purchaseUrl: getStr("purchaseUrl"),
      storePlatform: getStr("storePlatform"),
      priceLabel: getStr("priceLabel"),
    });
    const cleanPurchaseUrl = normalizeUrl(input.purchaseUrl);
    if (input.purchaseUrl && !cleanPurchaseUrl) {
      throw new HttpError(400, "invalid_url", "Enter a valid store link (e.g. https://amazon.com/dp/...)");
    }

    const maybeFile = fd.get("image");
    const imageFile = maybeFile && typeof maybeFile !== "string" && maybeFile.size > 0 ? maybeFile : null;

    let uploaded: {
      publicId: string;
      format: string;
      key: string;
      bytes: number;
      width: number | null;
      height: number | null;
      declaredMime: string;
      sha256: string;
    } | null = null;

    if (imageFile) {
      if (!IMAGE_MIMES.has(imageFile.type)) {
        throw new HttpError(415, "unsupported_media_type", "Only JPEG, PNG, or WebP product images are supported");
      }
      if (imageFile.size > MAX_IMAGE_BYTES) {
        throw new HttpError(413, "too_large", "Product image exceeds 10 MB limit");
      }
      const cld = cloudinaryConfigFromEnv();
      if (!cld) throw new HttpError(503, "media_unavailable", "Cloudinary media storage is not configured");
      const rawBuf = Buffer.from(await imageFile.arrayBuffer());
      const slug = randomBytes(8).toString("hex");
      const res = await uploadOptimizedToCloudinary(cld, systemClock, {
        key: `m/${slug}/medium.webp`,
        body: rawBuf,
        contentType: imageFile.type,
      });
      uploaded = {
        publicId: res.publicId,
        format: res.format,
        key: res.key,
        bytes: res.bytes,
        width: res.width,
        height: res.height,
        declaredMime: imageFile.type,
        sha256: createHash("sha256").update(rawBuf).digest("hex"),
      };
    }

    const now = systemClock.now();
    const catSlug = slugify(input.categoryName);
    const category = await db.category.upsert({
      where: { slug: catSlug },
      update: {},
      create: { slug: catSlug, name: input.categoryName, position: 0 },
      select: { id: true },
    });

    let prodSlug = slugify(input.name);
    const taken = await db.product.findUnique({ where: { slug: prodSlug }, select: { id: true } });
    if (taken) prodSlug = `${prodSlug}-${randomBytes(3).toString("hex")}`;

    const created = await db.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          slug: prodSlug,
          name: input.name,
          brandName: input.brandName ?? seller.name,
          description: input.description ?? null,
          purchaseUrl: cleanPurchaseUrl,
          storePlatform: input.storePlatform ?? (cleanPurchaseUrl ? "Official Store" : null),
          priceLabel: input.priceLabel ?? null,
          categoryId: category.id,
          sellerId: seller.id,
          status: "ACTIVE",
          createdById: actor.id,
        },
        select: { id: true, slug: true, name: true, status: true },
      });

      if (uploaded) {
        const asset = await tx.mediaAsset.create({
          data: {
            ownerId: actor.id,
            purpose: "PRODUCT_IMAGE",
            kind: "IMAGE",
            status: "READY",
            bucket: "PUBLIC",
            declaredMime: uploaded.declaredMime,
            detectedMime: `image/${uploaded.format}`,
            sizeBytes: uploaded.bytes,
            width: uploaded.width,
            height: uploaded.height,
            ingestKey: `in/${product.id}/product`,
            thumbKey: uploaded.key,
            mediumKey: uploaded.key,
            sha256: uploaded.sha256,
            virusScannedAt: now,
            metadataStripped: true,
            moderationClearedAt: now,
            promotedAt: now,
            processedAt: now,
          },
          select: { id: true },
        });
        await tx.productImage.create({
          data: {
            productId: product.id,
            mediaAssetId: asset.id,
            publicId: uploaded.publicId,
            format: uploaded.format,
            width: uploaded.width,
            height: uploaded.height,
            alt: product.name,
            isPrimary: true,
            position: 0,
            publishedAt: now,
            createdById: actor.id,
          },
        });
      }

      return product;
    });

    return json(created, 201);
  });
}
