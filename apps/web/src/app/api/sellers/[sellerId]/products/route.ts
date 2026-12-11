import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { cloudinaryConfigFromEnv, systemClock, uploadOptimizedToCloudinary } from "@rp/core";
import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireUser } from "@/server/session";
import { auditProductChange, authorizeSellerProducts, initialProductStatus } from "@/server/seller-products";
import { detectUploadMime } from "@/server/upload-checks";
import { safeStoreUrl } from "@/server/outbound";
import { downloadAmazonImage, parseImportedImageUrls, parseSpecs } from "@/server/product-import/images";
import { snapshotData, verifySnapshot } from "@/server/product-import/insight";
import { isValidGtin, normalizeGtin } from "@/server/product-listing";

export const runtime = "nodejs";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** Photos per listing (product_images.position is 0..11). */
const MAX_IMAGES = 8;

const productInput = z.object({
  name: z.string().trim().min(2, "Product name is required").max(120),
  brandName: z.string().trim().max(80).optional(),
  categoryName: z.string().trim().min(2).max(60).default("General"),
  description: z.string().trim().max(2000).optional(),
  purchaseUrl: z.string().trim().max(500).optional(),
  storePlatform: z.string().trim().max(40).optional(),
  priceLabel: z.string().trim().max(40).optional(),
  gtin: z.string().trim().max(20).optional().transform((v) => (v ? normalizeGtin(v) : undefined)).refine((v) => v === undefined || isValidGtin(v), "Enter a valid barcode (GTIN / EAN / UPC: 8, 12, 13 or 14 digits)."),
  mpn: z.string().trim().max(64).optional(),
});

/** Shared safety rules for store links (server/outbound.ts): public http(s) domains only. */
const normalizeUrl = (raw?: string): string | null => (raw ? safeStoreUrl(raw) : null);

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "product";

/**
 * Dedicated Seller Product Creation Endpoint:
 * Only OWNER/MANAGER of an active seller (or ADMIN staff with 2FA) can add products. Unverified sellers' listings start PENDING
 * and go live after admin approval (/admin/product-approvals); verified sellers publish immediately.
 */
export async function POST(req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId } = await params;

    const access = await authorizeSellerProducts(db, actor, sellerId);
    const { seller } = access;
    const status = initialProductStatus(access);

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
      gtin: getStr("gtin"),
      mpn: getStr("mpn"),
    });
    if (input.gtin && (await db.product.findFirst({ where: { gtin: input.gtin }, select: { id: true } }))) {
      throw new HttpError(409, "gtin_taken", "Another product already uses this barcode (GTIN). Check the number, or leave it empty.");
    }
    const cleanPurchaseUrl = normalizeUrl(input.purchaseUrl);
    if (input.purchaseUrl && !cleanPurchaseUrl) {
      throw new HttpError(400, "invalid_url", "Enter the full public address of the store page, e.g. https://amazon.com/dp/... (no short links, IP addresses or private sites).");
    }

    const imageFiles = fd.getAll("image").filter((f): f is File => typeof f !== "string" && f.size > 0);
    if (imageFiles.length > MAX_IMAGES) throw new HttpError(400, "too_many_images", `Up to ${MAX_IMAGES} photos per product`);
    // Amazon import: photos the seller picked in the import preview (Amazon CDN only) and the scraped spec table.
    const importedImageUrls = parseImportedImageUrls(getStr("importedImageUrls")).slice(0, Math.max(0, MAX_IMAGES - imageFiles.length));
    const specs = parseSpecs(getStr("specs"));
    // Amazon rating + AI buyer verdict: only from the server-signed import snapshot, for this seller and this ASIN.
    const external = verifySnapshot(getStr("externalToken"), seller.id, cleanPurchaseUrl, systemClock.now());

    const sources: { body: Buffer; contentType: string }[] = [];
    for (const imageFile of imageFiles) {
      if (!IMAGE_MIMES.has(imageFile.type)) {
        throw new HttpError(415, "unsupported_media_type", "Only JPEG, PNG, or WebP product images are supported");
      }
      if (imageFile.size > MAX_IMAGE_BYTES) {
        throw new HttpError(413, "too_large", "Product image exceeds 10 MB limit");
      }
      const body = Buffer.from(await imageFile.arrayBuffer());
      sources.push({ body, contentType: detectUploadMime(body, "IMAGE") });
    }
    if (importedImageUrls.length) {
      const downloaded = await Promise.all(importedImageUrls.map((u) => downloadAmazonImage(u)));
      // Same byte check as direct uploads; an Amazon CDN response that is not a real image is skipped, never stored.
      for (const d of downloaded) {
        if (!d) continue;
        try { sources.push({ body: d.body, contentType: detectUploadMime(d.body, "IMAGE") }); } catch { /* not an image: skip */ }
      }
    }

    const uploads: {
      publicId: string;
      format: string;
      key: string;
      bytes: number;
      width: number | null;
      height: number | null;
      declaredMime: string;
      sha256: string;
    }[] = [];

    if (sources.length) {
      const cld = cloudinaryConfigFromEnv();
      if (!cld) throw new HttpError(503, "media_unavailable", "Cloudinary media storage is not configured");
      for (const src of sources) {
        const slug = randomBytes(8).toString("hex");
        // One failed photo must not lose the whole listing: skip it, and fail clearly only when none could be stored.
        const res = await uploadOptimizedToCloudinary(cld, systemClock, {
          key: `m/${slug}/medium.webp`,
          body: src.body,
          contentType: src.contentType,
        }).catch((e: unknown) => {
          console.error("product photo upload failed", e instanceof Error ? e.message.slice(0, 160) : "error");
          return null;
        });
        if (!res) continue;
        uploads.push({
          publicId: res.publicId,
          format: res.format,
          key: res.key,
          bytes: res.bytes,
          width: res.width,
          height: res.height,
          declaredMime: src.contentType,
          sha256: createHash("sha256").update(src.body).digest("hex"),
        });
      }
    }

    if (sources.length && !uploads.length) {
      throw new HttpError(502, "media_upload_failed", "Your photos could not be saved right now. Please try again, or publish with your own photo.");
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
          priceUpdatedAt: input.priceLabel ? systemClock.now() : null,
          ...(specs ? { specs } : {}),
          gtin: input.gtin ?? null,
          mpn: input.mpn || null,
          ...(external ? snapshotData(external) : {}),
          categoryId: category.id,
          sellerId: seller.id,
          status,
          createdById: actor.id,
        },
        select: { id: true, slug: true, name: true, status: true },
      });

      for (const [position, uploaded] of uploads.entries()) {
        const asset = await tx.mediaAsset.create({
          data: {
            ownerId: actor.id,
            purpose: "PRODUCT_IMAGE",
            kind: "IMAGE",
            status: "READY",
            // PRIVATE, not PUBLIC: the DB CHECK chk_media_public_bucket (MED-037) only admits virus-scanned assets to PUBLIC, and
            // this direct-to-Cloudinary path is never scanned. The gallery is served from product_images.publishedAt + publicId,
            // not from the bucket, so the photo still shows.
            bucket: "PRIVATE",
            declaredMime: uploaded.declaredMime,
            detectedMime: `image/${uploaded.format}`,
            sizeBytes: uploaded.bytes,
            width: uploaded.width,
            height: uploaded.height,
            ingestKey: position === 0 ? `in/${product.id}/product` : `in/${product.id}/product-${position}`,
            thumbKey: uploaded.key,
            mediumKey: uploaded.key,
            sha256: uploaded.sha256,
            // Re-encoded to WebP by Cloudinary (metadata dropped). Not virus-scanned; cleared only by a human: an admin in the
            // approval queue (unverified sellers), or at creation when a verified business or staff lists it.
            metadataStripped: true,
            moderationClearedAt: status === "ACTIVE" ? now : null,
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
            isPrimary: position === 0,
            position,
            publishedAt: now,
            createdById: actor.id,
          },
        });
      }

      await auditProductChange(tx as unknown as typeof db, actor, access.asStaff, "product.create", product.id, { sellerId: seller.id, status, images: uploads.length, external: !!external });
      return product;
    }, { timeout: 20_000, maxWait: 10_000 }).catch((e: unknown) => {
      // Known DB conflicts become clear 409s instead of a generic 500.
      if ((e as { code?: string }).code === "P2002") throw new HttpError(409, "conflict", "This product already exists (same name, link or barcode). Please change it and try again.");
      throw e;
    });

    return json(created, 201);
  });
}
