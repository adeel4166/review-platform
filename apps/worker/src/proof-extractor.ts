import { GEMINI_URL_BASE, ProviderError, fetchTransport, type HttpTransport } from "@rp/core";
import type { ProofExtractor } from "./proofs";

/**
 * F4: Gemini multimodal proof-hint extractor (m4-m5-spec §5.6, PRV-004).
 * Receives REDACTED PNG pages + product name/brand only. Returns structured hints sanitized by `sanitizeAssessment`.
 * Never decides or sets the Verified Purchase label.
 */

const PROMPT_VERSION = "1";
const SYSTEM_INSTRUCTION = [
  "You extract purchase-proof hints from REDACTED receipt or order confirmation images.",
  "Never transcribe personal data (names, emails, phones, addresses, payment details).",
  "Return ONLY JSON matching the schema: merchant name + confidence, purchaseDate (YYYY-MM-DD) + confidence, and productMatch (0..1).",
].join(" ");

const PROOF_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    merchant: {
      type: "OBJECT",
      properties: { name: { type: "STRING" }, confidence: { type: "NUMBER" } },
      required: ["name", "confidence"],
    },
    purchaseDate: {
      type: "OBJECT",
      properties: { date: { type: "STRING" }, confidence: { type: "NUMBER" } },
      required: ["date", "confidence"],
    },
    productMatch: { type: "NUMBER" },
  },
} as const;

export function geminiProofExtractor(apiKey: string, model: string, transport: HttpTransport = fetchTransport): ProofExtractor {
  if (!/^[A-Za-z0-9._-]+$/.test(model)) throw new Error("Invalid model name for geminiProofExtractor");
  return {
    async extract({ pages, productName, brand }) {
      if (pages.length === 0) throw new ProviderError("schema");
      const parts: Record<string, unknown>[] = [
        { text: JSON.stringify({ productName, brand }) },
        ...pages.slice(0, 5).map((p) => ({ inlineData: { mimeType: "image/png", data: p.toString("base64") } })),
      ];
      const res = await transport({
        url: `${GEMINI_URL_BASE}${model}:generateContent`,
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts }],
          generationConfig: { temperature: 0, maxOutputTokens: 512, responseMimeType: "application/json", responseSchema: PROOF_RESPONSE_SCHEMA },
        }),
        timeoutMs: 25_000,
      });
      if (res.status === 429) throw new ProviderError("http_429");
      if (res.status >= 500) throw new ProviderError("http_5xx");
      if (res.status < 200 || res.status >= 300) throw new ProviderError("network");
      const body = JSON.parse(res.text) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
      const text = (body.candidates?.[0]?.content?.parts ?? []).filter((p) => typeof p?.text === "string" && !p.thought).map((p) => p.text).join("");
      const parsed = JSON.parse(text) as Record<string, unknown>;
      return {
        provider: "gemini",
        model,
        promptVersion: PROMPT_VERSION,
        ...(parsed.merchant ? { merchant: parsed.merchant } : {}),
        ...(parsed.purchaseDate ? { purchaseDate: parsed.purchaseDate } : {}),
        ...(typeof parsed.productMatch === "number" ? { productMatch: parsed.productMatch } : {}),
        flags: [],
      };
    },
  };
}
