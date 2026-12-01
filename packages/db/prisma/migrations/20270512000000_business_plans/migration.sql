-- Phase 4: business plans, sponsored placement and daily click history.
ALTER TABLE `sellers`
    ADD COLUMN `plan` ENUM('FREE', 'PRO') NOT NULL DEFAULT 'FREE',
    ADD COLUMN `planUntil` DATETIME(3) NULL,
    ADD COLUMN `planRequestedAt` DATETIME(3) NULL;

ALTER TABLE `products` ADD COLUMN `sponsoredUntil` DATETIME(3) NULL;

CREATE TABLE `product_click_daily` (
    `productId` VARCHAR(191) NOT NULL,
    `day` DATE NOT NULL,
    `clicks` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`productId`, `day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `product_click_daily` ADD CONSTRAINT `product_click_daily_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
