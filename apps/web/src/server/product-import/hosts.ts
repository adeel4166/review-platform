/**
 * Amazon image CDN hosts. Pure constants (edge-safe): shared by the CSP builder (img-src, so the seller import
 * preview can show the product photos) and the server-side image download allowlist (SSRF guard).
 */
export const AMAZON_IMAGE_HOSTS = [
  "m.media-amazon.com",
  "images-na.ssl-images-amazon.com",
  "images-eu.ssl-images-amazon.com",
  "images-fe.ssl-images-amazon.com",
] as const;

export const AMAZON_IMAGE_ORIGINS = AMAZON_IMAGE_HOSTS.map((h) => `https://${h}`);
