import sharp from "sharp";
import { MEDIA_MAX_PIXELS, type ProofFlagT } from "@rp/core";

/**
 * Verified Buyer forgery signals (F2) and perceptual hashing (F3) (m4-m5-spec §5.5.5, §5.6).
 * Purely boolean flags / 64-bit dHash: never persists raw EXIF, PDF metadata, or pixel data.
 */

export const PHASH_MAX_DISTANCE = 6;

const PDF_EDITOR_RE = /\b(photoshop|gimp|illustrator|canva|acrobat|foxit|sejda|ilovepdf|pdfescape|inkscape|figma|affinity|paint\.net|snapseed|lightroom|photopea|smallpdf|nitro\s*pdf|pdf-xchange)\b/i;
const IMAGE_EDITOR_RE = /\b(adobe\s*photoshop|photoshop|gimp|canva|affinity\s*photo|pixelmator|paint\.net|snapseed|lightroom|figma|photopea|picsart|facetune|corel\s*paintshop)\b/i;

/** F2 (PDF): inspects raw PDF metadata markers for editor producers and post-creation modifications. */
export function detectPdfForgerySignals(bytes: Buffer): ProofFlagT[] {
  const flags: ProofFlagT[] = [];
  const text = bytes.toString("latin1");

  const producer = /\/Producer\s*\(([^)]{0,200})\)/.exec(text)?.[1] ?? "";
  const creator = /\/Creator\s*\(([^)]{0,200})\)/.exec(text)?.[1] ?? "";
  if (PDF_EDITOR_RE.test(producer) || PDF_EDITOR_RE.test(creator)) {
    flags.push("PRODUCER_EDITOR");
  }

  const creationDate = /\/CreationDate\s*\(([^)]{4,64})\)/.exec(text)?.[1]?.trim();
  const modDate = /\/ModDate\s*\(([^)]{4,64})\)/.exec(text)?.[1]?.trim();
  const eofCount = (text.match(/%%EOF/g) ?? []).length;
  if ((creationDate && modDate && creationDate !== modDate) || eofCount > 1) {
    flags.push("PDF_MODIFIED");
  }

  return flags;
}

/**
 * F2 (Image): checks EXIF/XMP buffers for image-editor software tags and runs a lightweight block-level
 * Error Level Analysis (ELA) on JPEG images to flag localized re-compression anomalies.
 */
export async function detectImageForgerySignals(bytes: Buffer, mime: string): Promise<ProofFlagT[]> {
  const flags: ProofFlagT[] = [];
  const meta = await sharp(bytes, { failOn: "error", limitInputPixels: MEDIA_MAX_PIXELS }).metadata();

  const metaText = [meta.exif?.toString("latin1") ?? "", meta.xmp?.toString("latin1") ?? "", meta.iptc?.toString("latin1") ?? ""].join(" ");
  if (IMAGE_EDITOR_RE.test(metaText)) {
    flags.push("IMAGE_EDITOR_TAG");
  }

  if (mime === "image/jpeg" && (meta.width ?? 0) >= 64 && (meta.height ?? 0) >= 64) {
    const anomaly = await detectElaAnomaly(bytes);
    if (anomaly) flags.push("ELA_ANOMALY");
  }

  return flags;
}

/** Block-level Error Level Analysis (16x16 blocks on a max-512px normalized copy). */
export async function detectElaAnomaly(bytes: Buffer): Promise<boolean> {
  const orig = await sharp(bytes, { failOn: "error", limitInputPixels: MEDIA_MAX_PIXELS })
    .rotate()
    .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = orig.info;
  if (width < 32 || height < 32 || channels < 3) return false;

  const resavedJpeg = await sharp(orig.data, { raw: { width, height, channels } }).jpeg({ quality: 90 }).toBuffer();
  const resaved = await sharp(resavedJpeg).removeAlpha().raw().toBuffer();

  const block = 16;
  const bxCount = Math.floor(width / block);
  const byCount = Math.floor(height / block);
  if (bxCount * byCount < 4) return false;

  const blockMeans: number[] = [];
  for (let by = 0; by < byCount; by++) {
    for (let bx = 0; bx < bxCount; bx++) {
      let sum = 0;
      const count = block * block * 3;
      for (let y = by * block; y < (by + 1) * block; y++) {
        for (let x = bx * block; x < (bx + 1) * block; x++) {
          const idx = (y * width + x) * channels;
          sum += Math.abs(orig.data[idx]! - resaved[idx]!) + Math.abs(orig.data[idx + 1]! - resaved[idx + 1]!) + Math.abs(orig.data[idx + 2]! - resaved[idx + 2]!);
        }
      }
      blockMeans.push(sum / count);
    }
  }

  const sorted = [...blockMeans].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  // Localized splice heuristic: peak block error is both high in absolute terms and far above the image median.
  return max >= 25 && max >= Math.max(median, 1) * 6;
}

/**
 * F3: 64-bit difference hash (dHash) returned as a 16-character lowercase hex string.
 * Fits in PurchaseProofFile.perceptualHash (VARCHAR(32)) and is invariant to scaling and minor re-encoding.
 */
export async function computePerceptualHash(bytes: Buffer): Promise<string> {
  const { data } = await sharp(bytes, { failOn: "error", limitInputPixels: MEDIA_MAX_PIXELS })
    .rotate()
    .greyscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = data[y * 9 + x]!;
      const right = data[y * 9 + x + 1]!;
      bits = (bits << 1n) | (left > right ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, "0");
}

const POPCOUNT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

/** Hamming distance between two 16-char hex perceptual hashes. Returns Infinity for malformed inputs. */
export function hammingDistanceHex(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    const na = parseInt(a[i]!, 16);
    const nb = parseInt(b[i]!, 16);
    if (Number.isNaN(na) || Number.isNaN(nb)) return Number.POSITIVE_INFINITY;
    dist += POPCOUNT[na ^ nb]!;
  }
  return dist;
}
