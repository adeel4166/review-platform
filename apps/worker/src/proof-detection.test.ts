import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { FakeObjectStore, parseOrderRefKeys, type HttpRequest } from "@rp/core";
import { assessProof, processProofFile, type ProofDeps } from "./proofs";
import { createOcrRedactor, detectPiiWordIndices, extractOrderRefFromWords, isPiiToken, luhnValid, parseTesseractTsv, type OcrWord } from "./proof-redactor";
import { computePerceptualHash, detectPdfForgerySignals, hammingDistanceHex } from "./proof-signals";
import { geminiProofExtractor } from "./proof-extractor";
import { makeFakeDb } from "./test-fake-db";

const NOW = new Date("2026-12-10T12:00:00Z");

describe("F1: OCR redactor & PII detectors", () => {
  it("detects emails, phones, IBANs, Luhn cards, masked cards, addresses, and extracts orderRef", () => {
    expect(isPiiToken("buyer@example.com")).toBe(true);
    expect(isPiiToken("+1-555-867-5309")).toBe(true);
    expect(isPiiToken("DE89370400440532013000")).toBe(true);
    expect(isPiiToken("**** 4242")).toBe(true);
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
    expect(isPiiToken("Acme")).toBe(false);
    expect(isPiiToken("$49.99")).toBe(false);
    expect(isPiiToken("2026-12-01")).toBe(false);

    const words: OcrWord[] = [
      { text: "Acme", left: 10, top: 10, width: 40, height: 12, conf: 95, blockNum: 1, lineNum: 1 },
      { text: "Store", left: 55, top: 10, width: 40, height: 12, conf: 94, blockNum: 1, lineNum: 1 },
      { text: "Order", left: 10, top: 30, width: 40, height: 12, conf: 95, blockNum: 1, lineNum: 2 },
      { text: "#ORD-998123", left: 55, top: 30, width: 80, height: 12, conf: 92, blockNum: 1, lineNum: 2 },
      { text: "Email:", left: 10, top: 50, width: 40, height: 12, conf: 96, blockNum: 1, lineNum: 3 },
      { text: "alice@example.com", left: 55, top: 50, width: 110, height: 12, conf: 93, blockNum: 1, lineNum: 3 },
      { text: "123", left: 10, top: 70, width: 25, height: 12, conf: 91, blockNum: 1, lineNum: 4 },
      { text: "Main", left: 40, top: 70, width: 35, height: 12, conf: 91, blockNum: 1, lineNum: 4 },
      { text: "Street", left: 80, top: 70, width: 40, height: 12, conf: 91, blockNum: 1, lineNum: 4 },
    ];
    expect(extractOrderRefFromWords(words)).toBe("ORD-998123");
    const masked = detectPiiWordIndices(words);
    expect(masked.has(0)).toBe(false); // "Acme" stays visible
    expect(masked.has(3)).toBe(true); // order ref masked
    expect(masked.has(5)).toBe(true); // email masked
    expect(masked.has(6)).toBe(true); // street address masked
    expect(masked.has(8)).toBe(true);
  });

  it("parses Tesseract TSV output cleanly", () => {
    const tsv = [
      "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      "5\t1\t1\t1\t1\t1\t10\t20\t50\t14\t92.5\tAcme",
      "5\t1\t1\t1\t1\t2\t70\t20\t90\t14\t-1\t",
    ].join("\n");
    const parsed = parseTesseractTsv(tsv);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ text: "Acme", left: 10, top: 20, width: 50, height: 14, conf: 92.5 });
  });

  it("AUTO mode masks PII boxes in black while leaving non-PII pixels visible; fails closed to FULL_MASK on OCR error", async () => {
    const white = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const okRedactor = createOcrRedactor(async () => [
      { text: "Acme", left: 10, top: 10, width: 40, height: 12, conf: 95, blockNum: 1, lineNum: 1 },
      { text: "buyer@example.com", left: 80, top: 40, width: 80, height: 16, conf: 94, blockNum: 1, lineNum: 2 },
    ]);
    const auto = await okRedactor.redact({ bytes: white, mime: "image/png" });
    expect(auto.mode).toBe("AUTO");
    expect(auto.flags).toEqual([]);
    const raw = await sharp(auto.png).removeAlpha().raw().toBuffer();
    // Pixel at (5, 5) outside PII box stays white (255), pixel at (100, 48) inside PII box is black (0)
    const whitePx = raw[(5 * 200 + 5) * 3]!;
    const blackPx = raw[(48 * 200 + 100) * 3]!;
    expect(whitePx).toBe(255);
    expect(blackPx).toBe(0);

    const failingRedactor = createOcrRedactor(async () => { throw new Error("tesseract missing"); });
    const fallback = await failingRedactor.redact({ bytes: white, mime: "image/png" });
    expect(fallback.mode).toBe("FULL_MASK");
    expect(fallback.flags).toEqual(expect.arrayContaining(["REDACTION_FULL_MASK", "REDACTION_UNREADABLE"]));
  });
});

describe("F2 & F3: Forgery signals and pHash near-duplicate detection", () => {
  it("flags PDF editor producers and modified PDFs", () => {
    const edited = Buffer.from("%PDF-1.4\n/Producer (Adobe Photoshop 25.0)\n/CreationDate (D:20261201100000Z)\n/ModDate (D:20261202100000Z)\n%%EOF\n%%EOF");
    expect(detectPdfForgerySignals(edited)).toEqual(expect.arrayContaining(["PRODUCER_EDITOR", "PDF_MODIFIED"]));
    const clean = Buffer.from("%PDF-1.4\n/Producer (Stripe Invoice)\n/CreationDate (D:20261201100000Z)\n/ModDate (D:20261201100000Z)\n%%EOF");
    expect(detectPdfForgerySignals(clean)).toEqual([]);
  });

  it("computes stable 64-bit dHash and detects near-duplicate images (distance <= 6) in assessProof", async () => {
    // Gradient image so dHash has non-trivial bits
    const makeGradient = async (shift: number) => {
      const w = 64, h = 64;
      const buf = Buffer.alloc(w * h * 3);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const v = Math.min(255, Math.max(0, Math.round(((x + y) / (w + h)) * 240) + shift));
          const i = (y * w + x) * 3;
          buf[i] = v; buf[i + 1] = v; buf[i + 2] = v;
        }
      }
      return sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    };
    const img1 = await makeGradient(0);
    const img2 = await makeGradient(3); // slightly brighter copy (different sha256, identical/near-identical pHash)
    const h1 = await computePerceptualHash(img1);
    const h2 = await computePerceptualHash(img2);
    expect(h1).toHaveLength(16);
    expect(hammingDistanceHex(h1, h2)).toBeLessThanOrEqual(6);

    const h = makeFakeDb(["review", "user", "purchaseProof", "purchaseProofFile", "outboxEvent", "trustSignal", "reviewVote", "report"], {
      purchaseProof: (r, t) => ({ files: t.purchaseProofFile!.filter((f) => f.proofId === r.id), review: { createdAt: new Date("2026-11-01"), product: { name: "W" } } }),
      purchaseProofFile: (r, t) => ({ proof: { submittedById: t.purchaseProof!.find((p) => p.id === r.proofId)?.submittedById } }),
    });
    const store = new FakeObjectStore();
    const deps: ProofDeps = {
      db: h.db, store: store as never, buckets: { ingest: "ingest", private: "private" },
      redactor: createOcrRedactor(async () => [{ text: "Acme", left: 5, top: 5, width: 20, height: 10, conf: 95 }]),
      keys: parseOrderRefKeys("1:c2VjcmV0"), now: () => NOW,
    };
    h.t.purchaseProof!.push({ id: "pp", reviewId: "r1", submittedById: "u1", status: "PENDING", openKey: "r1", slaDueAt: new Date("2026-12-12"), legalHold: false });
    h.t.purchaseProofFile!.push({ id: "f1", proofId: "pp", ownerId: "u1", kind: "IMAGE", status: "PROCESSING", declaredMime: "image/png", sizeBytes: img1.length, storageKey: "in/proof/f1", isRedacted: false });
    await store.put("ingest", "in/proof/f1", img1);
    expect(await processProofFile(deps, "f1")).toBe("READY");
    expect(h.t.purchaseProofFile!.find((f) => f.id === "f1")!.perceptualHash).toBe(h1);

    // Another user's proof with near-duplicate perceptualHash (different sha256)
    h.t.purchaseProof!.push({ id: "other", reviewId: "r9", submittedById: "u2", status: "VERIFIED" });
    h.t.purchaseProofFile!.push({ id: "of", proofId: "other", sha256: "different-sha", perceptualHash: h2, isRedacted: false, status: "PURGED" });
    await assessProof({ db: h.db, store: store as never, buckets: deps.buckets, keys: [], now: () => NOW, extractor: null, takeBudget: async () => true }, "pp");
    expect(h.t.purchaseProof![0]!.flags).toContain("NEAR_DUPLICATE_IMAGE");
    expect(h.t.trustSignal![0]).toMatchObject({ type: "DUPLICATE_PROOF_DETECTED", userId: "u1" });
  });
});

describe("F4: Gemini ProofExtractor", () => {
  it("sends redacted pages + product info and returns structured hints without exposing the API key", async () => {
    let seen: HttpRequest | undefined;
    const transport = vi.fn(async (r: HttpRequest) => {
      seen = r;
      return {
        status: 200,
        text: JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ merchant: { name: "Acme", confidence: 0.92 }, purchaseDate: { date: "2026-11-20", confidence: 0.9 }, productMatch: 0.88 }) }] } }],
        }),
      };
    });
    const ext = geminiProofExtractor("test-secret-key", "gemini-flash-lite-latest", transport);
    const out = await ext.extract({ pages: [Buffer.from("png-bytes")], productName: "Acme Headphones", brand: "Acme" });
    expect(out).toMatchObject({ provider: "gemini", model: "gemini-flash-lite-latest", merchant: { name: "Acme", confidence: 0.92 }, productMatch: 0.88 });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(seen!.headers["x-goog-api-key"]).toBe("test-secret-key");
    expect(seen!.url).not.toContain("test-secret-key");
  });
});
