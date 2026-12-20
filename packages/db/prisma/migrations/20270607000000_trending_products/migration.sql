-- Admin-only trending shortlist (Amazon best sellers / movers) for bulk import.
CREATE TABLE `trending_products` (
    `id` VARCHAR(191) NOT NULL,
    `marketplace` VARCHAR(8) NOT NULL,
    `listType` VARCHAR(16) NOT NULL,
    `categoryKey` VARCHAR(64) NOT NULL,
    `externalId` VARCHAR(16) NOT NULL,
    `title` VARCHAR(300) NOT NULL,
    `price` VARCHAR(40) NULL,
    `rating` DOUBLE NULL,
    `imageUrl` VARCHAR(500) NULL,
    `rankPosition` INTEGER NOT NULL,
    `previousRank` INTEGER NULL,
    `firstSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastScrapedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `trending_products_marketplace_listType_categoryKey_externalI_key`(`marketplace`, `listType`, `categoryKey`, `externalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
