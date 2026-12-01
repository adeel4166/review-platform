-- Phase 3: the catalogue's "top rated" and "most reviewed" sorts were full scans.
CREATE INDEX `products_status_ratingAverage_idx` ON `products`(`status`, `ratingAverage`);
CREATE INDEX `products_status_reviewCount_idx` ON `products`(`status`, `reviewCount`);
