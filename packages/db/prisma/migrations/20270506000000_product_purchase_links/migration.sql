-- AlterTable: add external store purchase link, platform label, display price, and outbound click counter to products
ALTER TABLE `products`
    ADD COLUMN `purchaseUrl` VARCHAR(500) NULL,
    ADD COLUMN `storePlatform` VARCHAR(40) NULL,
    ADD COLUMN `priceLabel` VARCHAR(40) NULL,
    ADD COLUMN `outboundClicks` INTEGER NOT NULL DEFAULT 0;
