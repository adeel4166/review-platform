/** Catalog categories offered to sellers (kept in sync with the seller product form). */
export const PRODUCT_CATEGORIES = [
  "Electronics",
  "Home & Kitchen",
  "Fashion",
  "Beauty",
  "Software & SaaS",
  "Gaming",
  "Books",
  "Fitness",
  "Automotive",
  "General",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const isProductCategory = (v: unknown): v is ProductCategory =>
  typeof v === "string" && (PRODUCT_CATEGORIES as readonly string[]).includes(v);

// Whole-word match that also works for words starting/ending with accented letters (\b is ASCII-only).
const kw = (src: string) => new RegExp(`(?<!\\p{L})(?:${src})(?!\\p{L})`, "iu");

// Multilingual keywords (EN/FR/DE/IT/ES) matched against Amazon's breadcrumb and title.
const RULES: readonly (readonly [ProductCategory, RegExp])[] = [
  ["Gaming", kw("video ?games?|jeux vid[ée]o|videospiele|videogiochi|videojuegos|gaming|playstation|xbox|nintendo|console")],
  ["Books", kw("books?|livres?|b[üu]cher|libri|libros|kindle|paperback|hardcover|broch[ée]")],
  ["Software & SaaS", kw("software|logiciels?|subscription")],
  ["Beauty", kw("beauty|beaut[ée]|sch[öo]nheit|bellezza|belleza|makeup|maquillage|skin ?care|parfum|perfume|hair ?care")],
  ["Fashion", kw("clothing|fashion|v[êe]tements|bekleidung|abbigliamento|ropa|shoes|chaussures|schuhe|jewelry|bijoux|watches|montres")],
  ["Fitness", kw("sports?|fitness|outdoors?|exercise|yoga|camping|cycling|v[ée]lo")],
  ["Automotive", kw("automotive|auto|voiture|car|motorcycle|moto|kfz|automobile")],
  ["Home & Kitchen", kw("home|kitchen|cuisine|maison|k[üu]che|casa|cocina|furniture|meubles|garden|jardin|appliances?|[ée]lectrom[ée]nager|bricolage|tools|outils")],
  ["Electronics", kw("electronics?|[ée]lectronique|elektronik|elettronica|electr[óo]nica|computers?|informatique|phones?|t[ée]l[ée]phones?|headphones|casques?|camera|cam[ée]ra|audio|tv|laptop|tablet")],
];

/** Best-effort category for a product when no AI is available: breadcrumb first, then title. */
export function guessCategory(categoryPath: readonly string[], title: string): ProductCategory {
  const crumbs = categoryPath.join(" › ");
  for (const text of [crumbs, title]) {
    if (!text) continue;
    for (const [cat, re] of RULES) if (re.test(text)) return cat;
  }
  return "General";
}
