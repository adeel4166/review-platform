/** Storefront sort options (shared by the server page and the client select). Values match `productListQuery.sort`. */
export const SORTS = [
  { value: "new", label: "Newest" },
  { value: "top", label: "Top rated" },
  { value: "reviews", label: "Most reviewed" },
] as const;
