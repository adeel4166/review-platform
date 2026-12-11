-- Amazon rating snapshot + AI buyer verdict on products (server-set only).
ALTER TABLE `products`
  ADD COLUMN `externalSource` VARCHAR(40) NULL,
  ADD COLUMN `externalUrl` VARCHAR(500) NULL,
  ADD COLUMN `externalRating` DECIMAL(2, 1) NULL,
  ADD COLUMN `externalRatingCount` INTEGER NULL,
  ADD COLUMN `externalHistogram` JSON NULL,
  ADD COLUMN `externalInsight` JSON NULL,
  ADD COLUMN `externalFetchedAt` DATETIME(3) NULL;
