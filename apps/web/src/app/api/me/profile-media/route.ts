import { randomBytes } from "node:crypto";
import { cloudinaryConfigFromEnv, systemClock, uploadOptimizedToCloudinary } from "@rp/core";
import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { limitUploadSlot } from "@/server/ratelimit";
import { requireUser } from "@/server/session";
import { detectUploadMime } from "@/server/upload-checks";

export const runtime = "nodejs";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Upload an optimized profile photo ("avatar") or cover photo ("cover") to Cloudinary
 * and persist its key on the signed-in user's MySQL row.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireUser();
    await limitUploadSlot(actor.id); // shares the per-user upload budget (Cloudinary cost / storage abuse)
    // Bodies over ~10 MB are truncated before they reach the handler and then fail to parse; answer with a clear 413 instead.
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MAX_BYTES + 64 * 1024) {
      throw new HttpError(413, "too_large", "Image exceeds 10 MB limit");
    }
    let fd: FormData;
    try {
      fd = await req.formData();
    } catch {
      throw new HttpError(400, "invalid_upload", "The upload was interrupted or incomplete, please try again");
    }
    const kind = String(fd.get("kind") ?? "").toLowerCase();
    if (kind !== "avatar" && kind !== "cover") {
      throw new HttpError(400, "invalid_kind", "Specify kind as 'avatar' or 'cover'");
    }
    const file = fd.get("file");
    if (!file || typeof file === "string" || file.size === 0) {
      throw new HttpError(400, "file_required", "Please select an image file");
    }
    if (!IMAGE_MIMES.has(file.type)) {
      throw new HttpError(415, "unsupported_media_type", "Only JPEG, PNG, or WebP images are supported");
    }
    if (file.size > MAX_BYTES) {
      throw new HttpError(413, "too_large", "Image exceeds 10 MB limit");
    }
    const cld = cloudinaryConfigFromEnv();
    if (!cld) {
      throw new HttpError(503, "media_unavailable", "Cloudinary media storage is not configured");
    }

    const rawBuf = Buffer.from(await file.arrayBuffer());
    // The declared type is the browser's guess; the real type comes from the bytes (same check as the other direct upload paths).
    const sniffed = detectUploadMime(rawBuf, "IMAGE");
    const slug = randomBytes(8).toString("hex");
    const targetKey = `u/${actor.id}/${kind}-${slug}.webp`;
    const res = await uploadOptimizedToCloudinary(cld, systemClock, {
      key: targetKey,
      body: rawBuf,
      contentType: sniffed,
    });

    await db.user.update({
      where: { id: actor.id },
      data: kind === "avatar" ? { avatarKey: res.key } : { coverKey: res.key },
    });

    return json({ kind, key: res.key, url: res.deliveryUrl, bytes: res.bytes }, 200);
  });
}
