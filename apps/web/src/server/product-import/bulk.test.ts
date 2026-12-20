import { describe, expect, it } from "vitest";
import { BULK_MAX, parseBulkList } from "./bulk";

describe("parseBulkList", () => {
  it("reads ASINs and links, one per line or comma separated", () => {
    const r = parseBulkList("B09XYZ1234\nhttps://www.amazon.co.uk/dp/B0ABCDE123/ref=sr_1_1?x=1, b0fghij456", "US");
    expect(r.entries.map((e) => e.key)).toEqual(["US:B09XYZ1234", "UK:B0ABCDE123", "US:B0FGHIJ456"]);
    expect(r.invalid).toEqual([]);
  });

  it("drops repeats (the same product by link and by ASIN) and counts them", () => {
    const r = parseBulkList("B09XYZ1234 https://www.amazon.com/dp/B09XYZ1234 B09XYZ1234", "US");
    expect(r.entries).toHaveLength(1);
    expect(r.duplicates).toBe(2);
  });

  it("uses the chosen marketplace only for bare ASINs", () => {
    const r = parseBulkList("B09XYZ1234 https://www.amazon.de/dp/B0ABCDE123", "FR");
    expect(r.entries.map((e) => e.key)).toEqual(["FR:B09XYZ1234", "DE:B0ABCDE123"]);
  });

  it("skips a CSV header and quotes, and reports text that is not a product", () => {
    const r = parseBulkList('asin,url\n"B09XYZ1234",\nhello https://example.com/dp/B0ABCDE123', "US");
    expect(r.entries.map((e) => e.asin)).toEqual(["B09XYZ1234"]);
    expect(r.invalid).toEqual(["hello", "https://example.com/dp/B0ABCDE123"]);
  });

  it("keeps short links as they are and stops at the limit", () => {
    expect(parseBulkList("https://amzn.to/3abcdEF", "US").entries[0]).toMatchObject({ asin: null, input: "https://amzn.to/3abcdEF" });
    const many = Array.from({ length: BULK_MAX + 5 }, (_, i) => `B0${String(i).padStart(8, "0")}`).join("\n");
    const r = parseBulkList(many, "US");
    expect(r.entries).toHaveLength(BULK_MAX);
    expect(r.truncated).toBe(true);
  });
});
