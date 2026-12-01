-- CreateTable: product_import_settings (single "global" row; Amazon import policy, admin-editable, no secrets)
CREATE TABLE `product_import_settings` (
    `id` VARCHAR(16) NOT NULL DEFAULT 'global',
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `officialApiEnabled` BOOLEAN NOT NULL DEFAULT true,
    `scraperEnabled` BOOLEAN NOT NULL DEFAULT true,
    `aiEnhanceEnabled` BOOLEAN NOT NULL DEFAULT true,
    `geminiDailyLimit` INTEGER NOT NULL DEFAULT 20,
    `sellerDailyLimit` INTEGER NOT NULL DEFAULT 25,
    `appendPartnerTag` BOOLEAN NOT NULL DEFAULT false,
    `partnerTags` JSON NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: product_import_logs (one row per seller import attempt: quotas, Gemini budget, admin activity)
CREATE TABLE `product_import_logs` (
    `id` VARCHAR(191) NOT NULL,
    `sellerId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `asin` VARCHAR(10) NOT NULL,
    `marketplace` VARCHAR(4) NOT NULL,
    `source` ENUM('CREATORS_API', 'SCRAPER_API', 'DIRECT') NULL,
    `aiProvider` ENUM('GEMINI', 'GROQ', 'NONE') NOT NULL DEFAULT 'NONE',
    `status` ENUM('SUCCESS', 'FAILED') NOT NULL,
    `errorCode` VARCHAR(64) NULL,
    `durationMs` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `product_import_logs_sellerId_createdAt_idx`(`sellerId`, `createdAt`),
    INDEX `product_import_logs_aiProvider_createdAt_idx`(`aiProvider`, `createdAt`),
    INDEX `product_import_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKeys
ALTER TABLE `product_import_logs` ADD CONSTRAINT `product_import_logs_sellerId_fkey` FOREIGN KEY (`sellerId`) REFERENCES `sellers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `product_import_logs` ADD CONSTRAINT `product_import_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
