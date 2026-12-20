import { describe, expect, it, vi } from "vitest";
import { identifyProduct } from "./identify";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const env = { GEMINI_API_KEY: "k" };
const gemini = (text: string, status = 200) =>
  vi.fn<(u: unknown) => Promise<Response>>(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status })) as unknown as typeof fetch;

describe("identifyProduct", () => {
  it("returns the model's answer", async () => {
    const r = await identifyProduct(jpeg, env, gemini('{"type":"vacuum cleaner","brand":"Dyson","model":"V8","query":"Dyson V8 vacuum"}'));
    expect(r).toEqual({ type: "vacuum cleaner", brand: "Dyson", model: "V8", query: "Dyson V8 vacuum" });
  });
  it("builds a query when the model leaves it empty", async () => {
    expect((await identifyProduct(jpeg, env, gemini('{"type":"kettle","brand":"","model":null,"query":""}'))).query).toBe("kettle");
  });
  it("tries the next models when the earlier ones are busy", async () => {
    const f = vi.fn<(u: unknown) => Promise<Response>>(async (u) =>
      String(u).includes("flash-latest")
        ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"query":"kettle"}' }] } }] }))
        : new Response("{}", { status: 503 }));
    expect((await identifyProduct(jpeg, env, f as unknown as typeof fetch)).query).toBe("kettle");
    expect(f).toHaveBeenCalledTimes(3);
    expect(String(f.mock.calls[0]![0])).toContain("flash-lite-latest");
  });
  it("rejects a file that is not an image", async () => {
    await expect(identifyProduct(new Uint8Array([1, 2, 3]), env, gemini("{}"))).rejects.toMatchObject({ status: 415 });
  });
  it("reports no product, a missing key and a provider error clearly", async () => {
    await expect(identifyProduct(jpeg, env, gemini('{"type":"","brand":"","model":"","query":""}'))).rejects.toMatchObject({ code: "no_product" });
    await expect(identifyProduct(jpeg, {}, gemini("{}"))).rejects.toMatchObject({ code: "photo_search_unavailable" });
    await expect(identifyProduct(jpeg, env, gemini("{}", 429))).rejects.toMatchObject({ status: 503 });
  });
});
