import { describe, expect, it } from "vitest";
import { differs, mergeSpecKeys, specCanon, specValue, tidyValue } from "./compare-specs";

describe("compare specs (QA)", () => {
  it("merges the duplicate rows from the report", () => {
    const rows = mergeSpecKeys(["Hard Disk Size", "Hard-Drive Size", "Special Feature", "Other Special Features", "Graphics Card Description", "Graphics Description", "Brand"]);
    expect(rows.map((r) => r.keys.length)).toEqual([2, 2, 2, 1]);
    expect(specCanon("Hard Disk Size")).toBe(specCanon("Hard-Drive Size"));
  });
  it("takes the first filled value of a merged row", () => {
    const [row] = mergeSpecKeys(["Hard Disk Size", "Hard-Drive Size"]);
    expect(specValue({ "Hard Disk Size": "", "Hard-Drive Size": "1 TB" }, row!)).toBe("1 TB");
    expect(specValue({}, row!)).toBeNull();
  });
  it("fixes brand casing only", () => {
    expect(tidyValue("brand", "msi")).toBe("MSI");
    expect(tidyValue("brand", "dell technologies")).toBe("Dell Technologies");
    expect(tidyValue("brand", "HP")).toBe("HP");
    expect(tidyValue("color", "black")).toBe("black");
  });
  it("finds differences", () => {
    expect(differs(["16 GB", "16 gb"])).toBe(false);
    expect(differs(["16 GB", "32 GB"])).toBe(true);
    expect(differs(["16 GB", null])).toBe(true);
  });
});
