-- Phase 2: date every stored price ("price as of"); existing labels are dated by the row's last update.
ALTER TABLE `products` ADD COLUMN `priceUpdatedAt` DATETIME(3) NULL;
UPDATE `products` SET `priceUpdatedAt` = `updatedAt` WHERE `priceLabel` IS NOT NULL;
