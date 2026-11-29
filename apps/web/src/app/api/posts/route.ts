import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { MockModerationProvider, cloudinaryConfigFromEnv, systemClock, uploadOptimizedToCloudinary } from "@rp/core";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { limitReviewWrite } from "@/server/ratelimit";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const VIDEO_MIMES = new Set(["video/mp4", "video/quicktime"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const socialPostInput = z.object({
  mode: z.enum(["PHOTO", "REEL"]),
  caption: z.string().trim().max(2_200).default(""),
});

const externalReviewInput = z.object({
  mode: z.literal("EXTERNAL_REVIEW"),
  itemName: z.string().trim().min(2, "Enter the item name").max(120),
  storeName: z.string().trim().min(2).max(60).default("External Store"),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(3, "Enter a short headline").max(140),
  body: z.string().trim().min(10, "Write at least 10 characters").max(2_000),
});

const reviewPostInput = z.object({
  mode: z.enum(["REVIEW", "POST"]).default("REVIEW"),
  productId: z.string().min(1).max(64).optional(),
  productName: z.string().trim().min(2).max(120).optional(),
  brandName: z.string().trim().max(80).optional(),
  categoryName: z.string().trim().min(2).max(60).optional(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(10).max(10_000),
}).refine((v) => !!v.productId || !!v.productName, { message: "Select an existing product or enter a product name" });

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "item";

/**
 * Unified Instagram-style Create Studio endpoint (role-guarded via requireUser + rate-limited):
 * - mode="PHOTO" | "REEL": creates a standalone SocialPost (photo or video reel) optimized via Cloudinary.
 * - mode="REVIEW": creates a Product Review with optional Cloudinary photo/video attachment.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireUser();
    await limitReviewWrite(req, actor.id);
    const now = systemClock.now();

    let rawFields: Record<string, unknown>;
    let mediaFile: File | null = null;
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      const getStr = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() !== "" ? v : undefined; };
      rawFields = {
        mode: getStr("mode") ?? "PHOTO",
        caption: typeof fd.get("caption") === "string" ? String(fd.get("caption")) : "",
        itemName: getStr("itemName"),
        storeName: getStr("storeName"),
        productId: getStr("productId"),
        productName: getStr("productName"),
        brandName: getStr("brandName"),
        categoryName: getStr("categoryName"),
        rating: getStr("rating"),
        title: getStr("title"),
        body: getStr("body"),
      };
      const maybeFile = fd.get("media");
      if (maybeFile && typeof maybeFile !== "string" && maybeFile.size > 0) mediaFile = maybeFile;
    } else {
      rawFields = (await readJson(req)) as Record<string, unknown>;
    }

    const rawMode = typeof rawFields.mode === "string" ? rawFields.mode.toUpperCase() : "REVIEW";

    // Branch 1: Standalone Instagram-style Photo Post or Video Reel
    if (rawMode === "PHOTO" || rawMode === "REEL") {
      const input = socialPostInput.parse({ mode: rawMode, caption: rawFields.caption ?? "" });
      if (!mediaFile) {
        throw new HttpError(400, "media_required", input.mode === "REEL" ? "Please select a video for your reel" : "Please select a photo to share");
      }
      const isVideo = VIDEO_MIMES.has(mediaFile.type);
      const isImage = IMAGE_MIMES.has(mediaFile.type);
      if (input.mode === "PHOTO" && !isImage) {
        throw new HttpError(415, "unsupported_media_type", "Photo posts support JPEG, PNG, or WebP images");
      }
      if (input.mode === "REEL" && !isVideo) {
        throw new HttpError(415, "unsupported_media_type", "Video reels support MP4 or MOV videos");
      }
      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (mediaFile.size > maxBytes) {
        throw new HttpError(413, "too_large", isVideo ? "Video exceeds 50 MB limit" : "Image exceeds 10 MB limit");
      }
      const cld = cloudinaryConfigFromEnv();
      if (!cld) throw new HttpError(503, "media_unavailable", "Cloudinary media storage is not configured");

      const rawBuf = Buffer.from(await mediaFile.arrayBuffer());
      const assetSlug = randomBytes(10).toString("hex");
      const targetKey = isVideo ? `p/${assetSlug}/reel.mp4` : `p/${assetSlug}/photo.webp`;
      let res;
      try {
        res = await uploadOptimizedToCloudinary(cld, systemClock, { key: targetKey, body: rawBuf, contentType: mediaFile.type });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Media upload failed";
        throw new HttpError(502, "media_upload_failed", msg.includes("401") ? "Cloudinary credentials mismatch — check CLOUDINARY_API_SECRET in .env.local" : "Could not upload media to Cloudinary. Please try again.");
      }

      const post = await db.socialPost.create({
        data: {
          authorId: actor.id,
          kind: input.mode,
          caption: input.caption,
          mediaKey: res.key,
          mediaMime: isVideo ? "video/mp4" : `image/${res.format}`,
          sizeBytes: res.bytes,
          width: res.width,
          height: res.height,
          status: "PUBLISHED",
        },
        select: { id: true, kind: true, status: true },
      });

      return json({
        id: post.id,
        type: "SOCIAL_POST",
        kind: post.kind,
        status: post.status,
        mediaUrl: res.deliveryUrl,
        optimizedBytes: res.bytes,
      }, 201);
    }

    // Branch 1b: External Purchase Review (bought on Amazon, Daraz, local store, etc. — does NOT create a catalog product)
    if (rawMode === "EXTERNAL_REVIEW") {
      const input = externalReviewInput.parse(rawFields);
      let mediaKey = "";
      let mediaMime = "text/plain";
      let sizeBytes = 0;
      let width: number | null = null;
      let height: number | null = null;
      let kind: "PHOTO" | "REEL" = "PHOTO";
      let deliveryUrl: string | null = null;

      if (mediaFile) {
        const isVideo = VIDEO_MIMES.has(mediaFile.type);
        const isImage = IMAGE_MIMES.has(mediaFile.type);
        if (!isImage && !isVideo) throw new HttpError(415, "unsupported_media_type", "Only JPEG, PNG, WebP images and MP4/MOV videos are supported");
        const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (mediaFile.size > maxBytes) throw new HttpError(413, "too_large", isVideo ? "Video exceeds 50 MB limit" : "Image exceeds 10 MB limit");
        const cld = cloudinaryConfigFromEnv();
        if (!cld) throw new HttpError(503, "media_unavailable", "Cloudinary media storage is not configured");
        const rawBuf = Buffer.from(await mediaFile.arrayBuffer());
        const assetSlug = randomBytes(10).toString("hex");
        const targetKey = isVideo ? `p/${assetSlug}/reel.mp4` : `p/${assetSlug}/photo.webp`;
        const res = await uploadOptimizedToCloudinary(cld, systemClock, { key: targetKey, body: rawBuf, contentType: mediaFile.type });
        mediaKey = res.key;
        mediaMime = isVideo ? "video/mp4" : `image/${res.format}`;
        sizeBytes = res.bytes;
        width = res.width;
        height = res.height;
        kind = isVideo ? "REEL" : "PHOTO";
        deliveryUrl = res.deliveryUrl;
      }

      const formattedCaption = `[${input.rating}/5 · ${input.storeName}] ${input.itemName} — ${input.title}\n\n${input.body}`;
      const post = await db.socialPost.create({
        data: {
          authorId: actor.id,
          kind,
          caption: formattedCaption,
          mediaKey,
          mediaMime,
          sizeBytes,
          width,
          height,
          status: "PUBLISHED",
        },
        select: { id: true, kind: true, status: true },
      });

      return json({ id: post.id, type: "EXTERNAL_REVIEW", kind: post.kind, status: post.status, mediaUrl: deliveryUrl }, 201);
    }

    // Branch 2: Product Review (with optional Cloudinary photo/video)
    const input = reviewPostInput.parse(rawFields);

    let uploadedMedia: {
      kind: "IMAGE" | "VIDEO";
      declaredMime: string;
      detectedMime: string;
      key: string;
      bytes: number;
      width: number | null;
      height: number | null;
      sha256: string;
      deliveryUrl: string;
    } | null = null;

    if (mediaFile) {
      const isVideo = VIDEO_MIMES.has(mediaFile.type);
      const isImage = IMAGE_MIMES.has(mediaFile.type);
      if (!isImage && !isVideo) throw new HttpError(415, "unsupported_media_type", "Only JPEG, PNG, WebP images and MP4/MOV videos are supported");
      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (mediaFile.size > maxBytes) throw new HttpError(413, "too_large", isVideo ? "Video exceeds 50 MB limit" : "Image exceeds 10 MB limit");
      const cld = cloudinaryConfigFromEnv();
      if (!cld) throw new HttpError(503, "media_unavailable", "Cloudinary media storage is not configured");
      const rawBuf = Buffer.from(await mediaFile.arrayBuffer());
      const assetSlug = randomBytes(10).toString("hex");
      const targetKey = isVideo ? `m/${assetSlug}/video.mp4` : `m/${assetSlug}/medium.webp`;
      let res;
      try {
        res = await uploadOptimizedToCloudinary(cld, systemClock, { key: targetKey, body: rawBuf, contentType: mediaFile.type });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Media upload failed";
        throw new HttpError(502, "media_upload_failed", msg.includes("401") ? "Cloudinary credentials mismatch — check CLOUDINARY_API_SECRET in .env.local" : "Could not upload media to Cloudinary. Please try again.");
      }
      uploadedMedia = {
        kind: isVideo ? "VIDEO" : "IMAGE",
        declaredMime: mediaFile.type,
        detectedMime: isVideo ? "video/mp4" : `image/${res.format}`,
        key: res.key,
        bytes: res.bytes,
        width: res.width,
        height: res.height,
        sha256: createHash("sha256").update(rawBuf).digest("hex"),
        deliveryUrl: res.deliveryUrl,
      };
    }

    let productId = input.productId;
    let productSlug = "";

    if (productId) {
      const existing = await db.product.findFirst({ where: { id: productId, status: "ACTIVE" }, select: { id: true, slug: true, sellerId: true } });
      if (!existing) throw new HttpError(404, "not_found", "Product not found");
      if (existing.sellerId) {
        const ownSeller = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId: existing.sellerId, userId: actor.id } }, select: { userId: true } });
        if (ownSeller) throw new HttpError(403, "seller_self_review", "Sellers cannot review their own products");
      }
      productSlug = existing.slug;
    } else {
      // Strict role guard: only Staff/Admins or active Sellers may add new products to the catalog.
      const isStaff = actor.role !== "user";
      const isSeller = isStaff ? false : !!(await db.sellerMember.findFirst({ where: { userId: actor.id }, select: { sellerId: true } }));
      if (!isStaff && !isSeller) {
        throw new HttpError(403, "forbidden", "Only sellers and admins can add new products. Please select an existing product to review.");
      }
      const catName = input.categoryName || "General";
      const catSlug = slugify(catName);
      const category = await db.category.upsert({
        where: { slug: catSlug },
        update: {},
        create: { slug: catSlug, name: catName, position: 0 },
        select: { id: true },
      });
      const baseSlug = slugify(input.productName!);
      const existingBySlug = await db.product.findUnique({ where: { slug: baseSlug }, select: { id: true, slug: true } });
      if (existingBySlug) {
        productId = existingBySlug.id;
        productSlug = existingBySlug.slug;
      } else {
        const created = await db.product.create({
          data: {
            slug: baseSlug,
            name: input.productName!,
            brandName: input.brandName || null,
            categoryId: category.id,
            status: "ACTIVE",
            createdById: actor.id,
          },
          select: { id: true, slug: true },
        });
        productId = created.id;
        productSlug = created.slug;
      }
    }

    let publishNow = false;
    if (process.env.NODE_ENV !== "production" && (process.env.MODERATION_PROVIDER ?? "mock") === "mock") {
      const assessment = await new MockModerationProvider().assess({ title: input.title, body: input.body, rating: input.rating });
      if (assessment.score <= 0.2 && assessment.confidence >= 0.7) publishNow = true;
    }

    try {
      const review = await db.$transaction(async (tx) => {
        const r = await tx.review.create({
          data: {
            productId: productId!,
            authorId: actor.id,
            rating: input.rating,
            title: input.title,
            body: input.body,
            status: publishNow ? "PUBLISHED" : "PENDING",
            publishedVersion: publishNow ? 1 : null,
            publishedAt: publishNow ? now : null,
            revisions: {
              create: {
                version: 1,
                rating: input.rating,
                title: input.title,
                body: input.body,
                editorId: actor.id,
                status: publishNow ? "APPROVED" : "PENDING",
              },
            },
          },
          select: { id: true, status: true, productId: true },
        });
        if (uploadedMedia) {
          await tx.mediaAsset.create({
            data: {
              ownerId: actor.id,
              reviewId: r.id,
              purpose: "REVIEW",
              kind: uploadedMedia.kind,
              status: "READY",
              bucket: "PUBLIC",
              declaredMime: uploadedMedia.declaredMime,
              detectedMime: uploadedMedia.detectedMime,
              sizeBytes: uploadedMedia.bytes,
              width: uploadedMedia.width,
              height: uploadedMedia.height,
              ingestKey: `in/${r.id}/${uploadedMedia.kind.toLowerCase()}`,
              thumbKey: uploadedMedia.kind === "IMAGE" ? uploadedMedia.key : null,
              mediumKey: uploadedMedia.kind === "IMAGE" ? uploadedMedia.key : null,
              videoKey: uploadedMedia.kind === "VIDEO" ? uploadedMedia.key : null,
              sha256: uploadedMedia.sha256,
              virusScannedAt: now,
              metadataStripped: true,
              moderationClearedAt: now,
              promotedAt: now,
              processedAt: now,
              attachedInVersion: 1,
            },
          });
        }
        await tx.outboxEvent.create({
          data: {
            type: "review.submitted",
            aggregateId: r.id,
            payload: { subjectType: "REVIEW", subjectId: r.id, version: 1, trigger: "SUBMISSION" },
          },
        });
        if (publishNow) {
          const agg = await tx.review.aggregate({ where: { productId: productId!, status: "PUBLISHED" }, _avg: { rating: true }, _count: { _all: true } });
          await tx.product.update({
            where: { id: productId! },
            data: { ratingAverage: agg._avg.rating ?? 0, ratingCount: agg._count._all, reviewCount: agg._count._all },
          });
        }
        return r;
      });
      return json({
        id: review.id,
        type: "REVIEW",
        status: review.status,
        productSlug,
        mediaUrl: uploadedMedia?.deliveryUrl ?? null,
        optimizedBytes: uploadedMedia?.bytes ?? null,
      }, 201);
    } catch (e) {
      if (typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002") {
        throw new HttpError(409, "already_reviewed", "You have already posted a review for this product");
      }
      throw e;
    }
  });
}
