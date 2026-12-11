import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { ObjectStore } from "@rp/core";
import { reviewMediaState, stageReviewMedia } from "./review-media";

const store = (put: ObjectStore["put"]) => ({ store: { put } as unknown as ObjectStore, buckets: { ingest: "rp-ingest" } });

describe("review media (worker scan path)", () => {
  it("stages the original in the private ingest bucket, under the web credential's in/ prefix", async () => {
    const put = vi.fn<(b: string, k: string, body: Buffer, type: string) => Promise<void>>(async () => undefined);
    const bytes = Buffer.from("fake-jpeg-bytes");
    const out = await stageReviewMedia(store(put as unknown as ObjectStore["put"]), bytes, "image/jpeg");
    const [bucket, key, body, type] = put.mock.calls[0]!;
    expect(bucket).toBe("rp-ingest");
    expect(key).toMatch(/^in\/r-[0-9a-f]{24}$/);
    expect(body).toBe(bytes);
    expect(type).toBe("image/jpeg");
    expect(out).toEqual({ ingestKey: key, sha256: createHash("sha256").update(bytes).digest("hex"), sizeBytes: bytes.length, declaredMime: "image/jpeg" });
  });

  it("a storage failure is a clear 502, never a 500", async () => {
    await expect(stageReviewMedia(store(async () => { throw new Error("down"); }), Buffer.from("x"), "image/png")).rejects.toMatchObject({ status: 502, code: "media_upload_failed" });
  });

  it("maps asset rows to what the author sees", () => {
    expect(reviewMediaState({ status: "PROCESSING", bucket: "INGEST" })).toBe("CHECKING");
    expect(reviewMediaState({ status: "UPLOADING", bucket: "INGEST" })).toBe("CHECKING");
    expect(reviewMediaState({ status: "READY", bucket: "PRIVATE" })).toBe("READY");
    expect(reviewMediaState({ status: "READY", bucket: "PUBLIC" })).toBe("LIVE");
    expect(reviewMediaState({ status: "FAILED", bucket: "INGEST" })).toBe("FAILED");
  });
});
