import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { MEDIA_MAX_PIXELS } from "@rp/core";
import { runSandboxed } from "./media/sandbox";
import { PROOF_MASK_MAX_SIDE, type RedactionResult, type Redactor } from "./proofs";

/**
 * F1: In-house OCR + PII redaction adapter (ADR-0022, m4-m5-spec §5.5).
 * Runs Tesseract inside the bwrap/prlimit sandbox (no network). Fails closed to FULL_MASK on any OCR error,
 * unreadable page, or low median confidence (PRV-005, PRV-023). Never persists OCR text or raw PII (PRV-001).
 */

export interface OcrWord {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
  /** Tesseract confidence 0..100. */
  conf: number;
  lineNum?: number;
  blockNum?: number;
}

export type OcrRunner = (png: Buffer) => Promise<OcrWord[]>;

const MIN_MEDIAN_CONF = 50;
const MASK_PAD_PX = 4;

/** Parses Tesseract TSV output into word bounding boxes. */
export function parseTesseractTsv(tsv: string): OcrWord[] {
  const words: OcrWord[] = [];
  const lines = tsv.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split("\t");
    if (cols.length < 12) continue;
    const text = cols[11]!.trim();
    if (!text) continue;
    const blockNum = Number(cols[2]);
    const lineNum = Number(cols[4]);
    const left = Number(cols[6]);
    const top = Number(cols[7]);
    const width = Number(cols[8]);
    const height = Number(cols[9]);
    const conf = Number(cols[10]);
    if ([left, top, width, height, conf].some((n) => !Number.isFinite(n)) || width <= 0 || height <= 0 || conf < 0) continue;
    words.push({ text, left, top, width, height, conf, blockNum, lineNum });
  }
  return words;
}

/** Default sandboxed Tesseract OCR runner (runs in `media` group with `--unshare-all`, no network). */
export const tesseractOcrRunner: OcrRunner = async (png) => {
  const dir = await mkdtemp(path.join(tmpdir(), "rp-ocr-"));
  try {
    await writeFile(path.join(dir, "in.png"), png);
    const res = await runSandboxed("image", dir, "tesseract", ["in.png", "stdout", "--psm", "6", "tsv"], 30_000);
    if (res.code !== 0) throw new Error(`tesseract_exit_${res.code}`);
    return parseTesseractTsv(res.out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

/** Luhn checksum for 13–19 digit payment card numbers. */
export function luhnValid(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const IBAN_RE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
const PHONE_RE = /^(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}$/;
const MASKED_CARD_RE = /^(?:\*{4,}|x{4,}|•{4,})[- ]?\d{4}$/i;
const ADDRESS_LABEL_RE = /^(ship|shipping|bill|billing|deliver|delivery|recipient|customer|name|email|phone|tel|mobile|card|visa|mastercard|amex|iban|account|acct):?$/i;
const STREET_SUFFIX_RE = /^(st|street|ave|avenue|rd|road|blvd|boulevard|ln|lane|dr|drive|ct|court|apt|suite|ste|unit|floor|fl|box|way|pl|place|ter|terrace)\.?$/i;
const ORDER_LABEL_RE = /^(order|invoice|confirmation|ref|reference|receipt)(?:#|:|no\.?|id)?$/i;
const ORDER_VALUE_RE = /^#?[A-Za-z0-9][A-Za-z0-9-]{4,31}$/;

/** Pure PII token detector (email, IBAN, phone, card, masked card). */
export function isPiiToken(raw: string): boolean {
  const t = raw.trim().replace(/^[,;()<>]+|[,;()<>]+$/g, "");
  if (!t) return false;
  if (EMAIL_RE.test(t)) return true;
  const compact = t.replace(/[\s-]/g, "");
  if (IBAN_RE.test(compact.toUpperCase())) return true;
  if (MASKED_CARD_RE.test(t)) return true;
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 13 && digits.length <= 19 && luhnValid(digits)) return true;
  // Phone numbers: at least 7 digits, not a date (YYYY-MM-DD / DD/MM/YYYY) or currency amount
  if (digits.length >= 7 && digits.length <= 15 && !/^\$?\d+[.,]\d{2}$/.test(t) && !/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(t) && PHONE_RE.test(t)) {
    return true;
  }
  return false;
}

/**
 * Identifies indices of OCR words that contain or sit on PII lines (emails, phones, cards, IBANs,
 * recipient/shipping/billing lines, street addresses, and raw order IDs).
 */
export function detectPiiWordIndices(words: readonly OcrWord[]): Set<number> {
  const mask = new Set<number>();
  // Group words by (blockNum, lineNum) for line-level PII detection (addresses, split phone/card numbers, Ship-to lines).
  const byLine = new Map<string, number[]>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (isPiiToken(w.text)) mask.add(i);
    const key = `${w.blockNum ?? 0}:${w.lineNum ?? Math.round(w.top / 12)}`;
    const arr = byLine.get(key) ?? [];
    arr.push(i);
    byLine.set(key, arr);
  }

  for (const idxs of byLine.values()) {
    const lineText = idxs.map((i) => words[i]!.text).join(" ");
    const lineDigits = lineText.replace(/\D/g, "");
    // Multi-token credit card or IBAN split by spaces
    if (lineDigits.length >= 13 && lineDigits.length <= 19 && luhnValid(lineDigits)) {
      idxs.forEach((i) => mask.add(i));
      continue;
    }
    if (IBAN_RE.test(lineText.replace(/\s+/g, "").toUpperCase())) {
      idxs.forEach((i) => mask.add(i));
      continue;
    }
    // Line starting with a personal label ("Ship to: John Doe", "Email: ...", "Card ending in 1234") -> mask values after label
    const first = words[idxs[0]!]!.text;
    if (ADDRESS_LABEL_RE.test(first) && idxs.length > 1) {
      for (let k = 1; k < idxs.length; k++) mask.add(idxs[k]!);
      continue;
    }
    // Street address line: starts with a house number and contains a street suffix ("123 Main St")
    if (/^\d{1,6}$/.test(first) && idxs.some((i) => STREET_SUFFIX_RE.test(words[i]!.text))) {
      idxs.forEach((i) => mask.add(i));
    }
    // Mask order number values on the redacted image (hashed in memory first)
    for (let k = 0; k < idxs.length - 1; k++) {
      if (ORDER_LABEL_RE.test(words[idxs[k]!]!.text) && ORDER_VALUE_RE.test(words[idxs[k + 1]!]!.text)) {
        mask.add(idxs[k + 1]!);
      }
    }
  }
  return mask;
}

/** Extracts an order reference in memory so the caller can HMAC-hash and immediately discard it (PRV-001). */
export function extractOrderRefFromWords(words: readonly OcrWord[]): string | undefined {
  for (let i = 0; i < words.length; i++) {
    const t = words[i]!.text;
    const inline = /^(?:order|invoice|confirmation)(?:\s*#|#|:)([A-Za-z0-9-]{5,32})$/i.exec(t);
    if (inline?.[1]) return inline[1];
    if (ORDER_LABEL_RE.test(t) && i + 1 < words.length) {
      const next = words[i + 1]!.text.replace(/^#/, "");
      if (ORDER_VALUE_RE.test(next) && /\d/.test(next)) return next;
    }
  }
  return undefined;
}

async function fullBlackMask(width: number, height: number): Promise<RedactionResult> {
  const png = await sharp({ create: { width: Math.max(1, width), height: Math.max(1, height), channels: 3, background: "#000" } }).png().toBuffer();
  return { png, mode: "FULL_MASK", flags: ["REDACTION_FULL_MASK", "REDACTION_UNREADABLE"] };
}

/**
 * Creates a fail-closed OCR redactor. When OCR succeeds with sufficient confidence, only detected PII boxes
 * are burned with solid-black pixels (mode = AUTO), leaving merchant/date/total visible for staff verification.
 * On any failure or low-confidence OCR, falls back to FULL_MASK (PRV-005, PRV-023).
 */
export function createOcrRedactor(ocr: OcrRunner = tesseractOcrRunner): Redactor {
  return {
    async redact({ bytes, mime }): Promise<RedactionResult> {
      if (mime === "application/pdf") throw new Error("pdf_rasteriser_unavailable");
      const meta = await sharp(bytes, { failOn: "error", limitInputPixels: MEDIA_MAX_PIXELS }).rotate().metadata();
      const swap = (meta.orientation ?? 1) >= 5;
      const rawW = (swap ? meta.height : meta.width) ?? 1;
      const rawH = (swap ? meta.width : meta.height) ?? 1;
      const scale = Math.min(1, PROOF_MASK_MAX_SIDE / Math.max(rawW, rawH));
      const width = Math.max(1, Math.round(rawW * scale));
      const height = Math.max(1, Math.round(rawH * scale));

      // Re-encode to flat RGB PNG first (strips EXIF, ICC profiles, layers).
      const cleanPng = await sharp(bytes, { failOn: "error", limitInputPixels: MEDIA_MAX_PIXELS })
        .rotate()
        .resize(width, height, { fit: "fill" })
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer();

      let words: OcrWord[];
      try {
        words = await ocr(cleanPng);
      } catch {
        return fullBlackMask(width, height);
      }

      if (words.length === 0) return fullBlackMask(width, height);
      const confs = words.map((w) => w.conf).sort((a, b) => a - b);
      const medianConf = confs[Math.floor(confs.length / 2)] ?? 0;
      if (medianConf < MIN_MEDIAN_CONF) return fullBlackMask(width, height);

      const orderRef = extractOrderRefFromWords(words);
      const piiIdxs = detectPiiWordIndices(words);

      if (piiIdxs.size === 0) {
        return { png: cleanPng, mode: "AUTO", flags: [], ...(orderRef ? { orderRef } : {}) };
      }

      const rects = [...piiIdxs].map((idx) => {
        const w = words[idx]!;
        const x = Math.max(0, Math.floor(w.left - MASK_PAD_PX));
        const y = Math.max(0, Math.floor(w.top - MASK_PAD_PX));
        const rw = Math.min(width - x, Math.ceil(w.width + MASK_PAD_PX * 2));
        const rh = Math.min(height - y, Math.ceil(w.height + MASK_PAD_PX * 2));
        return `<rect x="${x}" y="${y}" width="${Math.max(1, rw)}" height="${Math.max(1, rh)}" fill="#000000"/>`;
      });
      const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rects.join("")}</svg>`);

      const maskedPng = await sharp(cleanPng)
        .composite([{ input: overlay, top: 0, left: 0 }])
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer();

      return { png: maskedPng, mode: "AUTO", flags: [], ...(orderRef ? { orderRef } : {}) };
    },
  };
}
