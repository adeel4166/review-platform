import { isAmazonImageUrl } from "./amazon";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Downloads one image chosen during an Amazon import. Only Amazon's image CDN is allowed (checked again here, never
 * trusting the client), redirects are refused, and the body is capped at 10 MB. Returns null on any failure so one
 * broken photo never blocks publishing the product.
 */
export async function downloadAmazonImage(url: string, fetchImpl: typeof fetch = fetch): Promise<{ body: Buffer; contentType: string } | null> {
  if (!isAmazonImageUrl(url)) return null;
  try {
    const res = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(15_000) });
    if (!res.ok || !res.body) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!IMAGE_MIMES.has(type)) return null;
    const declared = Number(res.headers.get("content-length") ?? "0");
    if (declared > MAX_BYTES) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
    return total > 0 ? { body: Buffer.concat(chunks), contentType: type } : null;
  } catch {
    return null;
  }
}

/** Parses the `importedImageUrls` form field: a JSON array of Amazon CDN URLs, de-duplicated, at most `max`. */
export function parseImportedImageUrls(raw: string | undefined, max = 6): string[] {
  if (!raw) return [];
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const u of arr) if (isAmazonImageUrl(u) && !out.includes(u)) out.push(u);
  return out.slice(0, max);
}

/** Parses the `specs` form field: a flat JSON object of short strings (at most 30 rows). */
export function parseSpecs(raw: string | undefined): Record<string, string> | null {
  if (!raw) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = k.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!key || typeof v !== "string") continue;
    const val = v.replace(/\s+/g, " ").trim().slice(0, 300);
    if (val) out[key] = val;
    if (Object.keys(out).length >= 30) break;
  }
  return Object.keys(out).length ? out : null;
}
