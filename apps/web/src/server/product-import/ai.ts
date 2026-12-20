import { z } from "zod";
import { PRODUCT_CATEGORIES, isProductCategory, type ProductCategory } from "./categories";
import type { AmazonProductData, ImportAi } from "./types";

/**
 * AI listing copy, same provider chain as Bokasha: Google Gemini first (its free tier allows ~20 requests a day,
 * tracked by the caller), then Groq's OpenAI-compatible API with a model fallback chain when Gemini is over its
 * budget, rate-limited (429) or failing. Keys are env-only: GEMINI_API_KEY, GROQ_API_KEY.
 */
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";
const DEFAULT_GROQ_MODELS = ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "llama-3.3-70b-versatile"];

export interface AiListing {
  name: string;
  overview: string;
  highlights: string[];
  category: ProductCategory | null;
}

const stripTags = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/[*_`#]+/g, "").replace(/\s+/g, " ").trim();

const aiSchema = z.object({
  name: z.string().min(2),
  overview: z.string().min(10),
  highlights: z.array(z.string()).default([]),
  category: z.string().optional(),
});

/** Validates and clamps a model's JSON answer; returns null when it is unusable. Exported for tests. */
export function parseAiListing(text: string | null | undefined): AiListing | null {
  if (!text) return null;
  let raw = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
  if (fenced) raw = fenced[1]!;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = aiSchema.safeParse(parsed);
  if (!r.success) return null;
  const name = stripTags(r.data.name).slice(0, 120);
  const overview = stripTags(r.data.overview).slice(0, 700);
  if (name.length < 2 || overview.length < 10) return null;
  return {
    name,
    overview,
    highlights: r.data.highlights.map((h) => stripTags(h).replace(/^[-•·\s]+/, "").slice(0, 160)).filter((h) => h.length > 3).slice(0, 6),
    category: isProductCategory(r.data.category) ? r.data.category : null,
  };
}

function buildPrompt(p: AmazonProductData): { system: string; user: string } {
  const system = [
    "You write product listings for an English-language product review marketplace.",
    "Return ONLY a JSON object with exactly these keys:",
    '"name": the clean product name, at most 110 characters: brand + model + the one key descriptor. No keyword stuffing, no marketing claims, no prices.',
    '"overview": 2-3 factual sentences (at most 600 characters) describing what the product is and who it suits.',
    '"highlights": an array of 3 to 6 short factual feature bullets (each at most 140 characters, no leading dash).',
    `"category": exactly one of ${JSON.stringify(PRODUCT_CATEGORIES)}.`,
    "Write in English even when the source is in another language. Use only facts present in the source data; never invent specifications, prices, awards or ratings. Plain text only: no HTML, no markdown.",
  ].join("\n");
  const specs = Object.entries(p.specs).slice(0, 25).map(([k, v]) => `- ${k}: ${v}`).join("\n");
  const user = [
    `Marketplace: Amazon ${p.marketplace}`,
    `Source title: ${p.title}`,
    p.brand ? `Brand: ${p.brand}` : "",
    p.categoryPath.length ? `Amazon category: ${p.categoryPath.join(" > ")}` : "",
    p.bulletPoints.length ? `Feature bullets:\n${p.bulletPoints.map((b) => `- ${b}`).join("\n")}` : "",
    p.description ? `Description: ${p.description.slice(0, 1500)}` : "",
    specs ? `Specifications:\n${specs}` : "",
  ].filter(Boolean).join("\n\n");
  return { system, user };
}

class ProviderError extends Error {
  constructor(public status: number) {
    super(`provider_${status}`);
  }
}

async function callGemini(key: string, model: string, prompt: { system: string; user: string }, fetchImpl: typeof fetch, timeoutMs: number): Promise<string | null> {
  const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "Content-Type": "application/json", "x-goog-api-key": key }, // header, never the URL: keys stay out of logs
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: "user", parts: [{ text: prompt.user }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new ProviderError(res.status);
  const body = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  return body?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? null;
}

/** Google often answers "high demand" or very slowly for one model: a busy or slow call is tried once more on the light model. */
const GEMINI_BACKUP_MODEL = "gemini-flash-lite-latest";
async function callGeminiWithBackup(key: string, env: Record<string, string | undefined>, prompt: { system: string; user: string }, fetchImpl: typeof fetch): Promise<string | null> {
  const first = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  try {
    return await callGemini(key, first, prompt, fetchImpl, 20_000);
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : 0;
    if (first === GEMINI_BACKUP_MODEL || (status && status !== 429 && status !== 404 && status < 500)) throw e;
    return callGemini(key, GEMINI_BACKUP_MODEL, prompt, fetchImpl, 15_000);
  }
}

async function callGroq(key: string, model: string, prompt: { system: string; user: string }, fetchImpl: typeof fetch): Promise<string | null> {
  const res = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }],
      temperature: 0.4,
      max_tokens: 2048,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) throw new ProviderError(res.status);
  const body = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  return body?.choices?.[0]?.message?.content ?? null;
}

export interface AiOptions {
  /** False once the rolling 24 h Gemini budget is spent: go straight to Groq. */
  geminiAllowed: boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

/**
 * Generates listing copy. Never throws: any provider failure falls through to the next one, and a total failure
 * returns `{ provider: "NONE", listing: null }` so the import still succeeds with the raw Amazon text.
 */
export async function generateListing(p: AmazonProductData, opts: AiOptions): Promise<{ provider: ImportAi; listing: AiListing | null }> {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const prompt = buildPrompt(p);

  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey && opts.geminiAllowed) {
    try {
      const listing = parseAiListing(await callGeminiWithBackup(geminiKey, env, prompt, fetchImpl));
      if (listing) return { provider: "GEMINI", listing };
    } catch (e) {
      console.warn("product-import: gemini unavailable, falling back to groq", e instanceof ProviderError ? e.status : e instanceof Error ? e.name : "error");
    }
  }

  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const models = env.GROQ_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) ?? DEFAULT_GROQ_MODELS;
    for (const model of models.length ? models : DEFAULT_GROQ_MODELS) {
      try {
        const listing = parseAiListing(await callGroq(groqKey, model, prompt, fetchImpl));
        if (listing) return { provider: "GROQ", listing };
      } catch (e) {
        console.warn("product-import: groq model failed, trying next", model, e instanceof ProviderError ? e.status : e instanceof Error ? e.name : "error");
      }
    }
  }
  return { provider: "NONE", listing: null };
}

/**
 * Any JSON task through the same providers as the listing copy (Gemini first, then each Groq model). Returns the raw JSON text
 * of the first provider that answers, or null. Never throws. Used by review translation (server/review-translate.ts).
 */
export async function generateJsonText(prompt: { system: string; user: string }, opts: AiOptions): Promise<{ provider: ImportAi; text: string } | null> {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey && opts.geminiAllowed) {
    try {
      const text = await callGeminiWithBackup(geminiKey, env, prompt, fetchImpl);
      if (text) return { provider: "GEMINI", text };
    } catch (e) {
      console.warn("ai: gemini unavailable, falling back to groq", e instanceof ProviderError ? e.status : e instanceof Error ? e.name : "error");
    }
  }
  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const models = env.GROQ_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) ?? DEFAULT_GROQ_MODELS;
    for (const model of models.length ? models : DEFAULT_GROQ_MODELS) {
      try {
        const text = await callGroq(groqKey, model, prompt, fetchImpl);
        if (text) return { provider: "GROQ", text };
      } catch (e) {
        console.warn("ai: groq model failed, trying next", model, e instanceof ProviderError ? e.status : e instanceof Error ? e.name : "error");
      }
    }
  }
  return null;
}

export const aiConfigured = (env: Record<string, string | undefined> = process.env) => ({
  gemini: !!env.GEMINI_API_KEY?.trim(),
  groq: !!env.GROQ_API_KEY?.trim(),
  geminiModel: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
});
