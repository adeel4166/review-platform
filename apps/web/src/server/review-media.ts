import { createHash, randomBytes } from "node:crypto";
import type { ObjectStore } from "@rp/core";
import { HttpError } from "./http";

/**
 * Review photo/video upload (option b): the original goes to the private INGEST bucket, never straight to the public tier. The worker
 * (apps/worker/src/media.ts) then validates it, scans it with ClamAV, strips metadata and writes PRIVATE variants; it becomes PUBLIC only
 * when the review is published (media.promote / reconcilePublication). So the DB CHECK chk_media_public_bucket (MED-037) always holds.
 */
export async function stageReviewMedia(
  st: { store: ObjectStore; buckets: { ingest: string } },
  bytes: Buffer,
  detectedMime: string,
): Promise<{ ingestKey: string; sha256: string; sizeBytes: number; declaredMime: string }> {
  const ingestKey = `in/r-${randomBytes(12).toString("hex")}`;
  try {
    await st.store.put(st.buckets.ingest, ingestKey, bytes, detectedMime);
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "review media staging failed", reason: err instanceof Error ? err.message.slice(0, 200) : "unknown" }));
    throw new HttpError(502, "media_upload_failed", "Could not upload your media. Please try again.");
  }
  // declaredMime = the sniffed type: the worker refuses a file whose real type differs from the declared one.
  return { ingestKey, sha256: createHash("sha256").update(bytes).digest("hex"), sizeBytes: bytes.length, declaredMime: detectedMime };
}

/** What the author sees for one attached file. CHECKING = safety check running; READY = passed, shows once the review is published. */
export type ReviewMediaState = "CHECKING" | "READY" | "LIVE" | "FAILED";

export function reviewMediaState(a: { status: string; bucket: string }): ReviewMediaState {
  if (a.status === "FAILED") return "FAILED";
  if (a.status === "READY") return a.bucket === "PUBLIC" ? "LIVE" : "READY";
  return "CHECKING";
}
