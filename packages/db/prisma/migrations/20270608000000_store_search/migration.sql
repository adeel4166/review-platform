-- Price Finder: cached store searches and the daily scraping-credit meter.
CREATE TABLE `store_searches` (
    `id` VARCHAR(191) NOT NULL,
    `store` VARCHAR(12) NOT NULL,
    `queryKey` VARCHAR(120) NOT NULL,
    `results` JSON NOT NULL,
    `fetchedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `store_searches_store_queryKey_key`(`store`, `queryKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `store_usage` (
    `day` VARCHAR(10) NOT NULL,
    `credits` INTEGER NOT NULL DEFAULT 0,
    `fetches` INTEGER NOT NULL DEFAULT 0,
    `cacheHits` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
