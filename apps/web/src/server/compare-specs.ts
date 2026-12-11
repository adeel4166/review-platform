/**
 * QA compare page: merge spec rows that mean the same thing ("Hard Disk Size" + "Hard-Drive Size", "Special Feature" + "Other
 * Special Features", "Graphics Card Description" + "Graphics Description"), tidy labels and brand casing, and find differences.
 */
export const specCanon = (key: string): string =>
  key.toLowerCase().replace(/[_\-\s]+/g, " ").trim()
    .replace(/\bhard ?disk\b/g, "hard drive")
    .split(" ").filter((w) => !["other", "card", "description", "the"].includes(w)).join("")
    .replace(/[^a-z0-9]/g, "").replace(/s$/, "");

export const specLabel = (key: string): string => {
  const s = key.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : key;
};

/** "msi" -> "MSI", "dell technologies" -> "Dell Technologies"; mixed-case values are left alone. */
export function tidyValue(canon: string, value: string): string {
  if (canon !== "brand" || value !== value.toLowerCase()) return value;
  return value.length <= 4 ? value.toUpperCase() : value.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export interface SpecRow { canon: string; label: string; keys: string[] }

/** One row per meaning, in first-seen order; `keys` are all raw keys merged into it. */
export function mergeSpecKeys(keys: readonly string[]): SpecRow[] {
  const rows = new Map<string, SpecRow>();
  for (const k of keys) {
    const c = specCanon(k) || k;
    const row = rows.get(c);
    if (row) row.keys.push(k); else rows.set(c, { canon: c, label: specLabel(k), keys: [k] });
  }
  return [...rows.values()];
}

/** First non-empty value among the merged keys. */
export function specValue(specs: Record<string, unknown> | null | undefined, row: SpecRow): string | null {
  for (const k of row.keys) {
    const v = specs?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return tidyValue(row.canon, String(v));
  }
  return null;
}

/** True when the products do not all show the same value for the row. */
export const differs = (values: readonly (string | null)[]): boolean => new Set(values.map((v) => (v ?? "").trim().toLowerCase())).size > 1;
