-- Sprint 2B: cached machine translations of published reviews.
CREATE TABLE `review_translations` (
    `reviewId` VARCHAR(191) NOT NULL,
    `sourceVersion` INTEGER NOT NULL,
    `locale` VARCHAR(8) NOT NULL,
    `title` VARCHAR(300) NOT NULL,
    `body` TEXT NOT NULL,
    `provider` VARCHAR(16) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`reviewId`, `sourceVersion`, `locale`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `review_translations` ADD CONSTRAINT `review_translations_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `reviews`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
