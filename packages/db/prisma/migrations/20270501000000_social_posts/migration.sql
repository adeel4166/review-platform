-- CreateTable: standalone Instagram-style photo posts and video reels
CREATE TABLE `social_posts` (
    `id` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `kind` ENUM('PHOTO', 'REEL') NOT NULL DEFAULT 'PHOTO',
    `caption` TEXT NOT NULL,
    `mediaKey` VARCHAR(255) NOT NULL,
    `mediaMime` VARCHAR(127) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `status` ENUM('PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED', 'REMOVED', 'DELETED') NOT NULL DEFAULT 'PUBLISHED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `social_posts_authorId_status_createdAt_idx`(`authorId`, `status`, `createdAt` DESC),
    INDEX `social_posts_status_createdAt_idx`(`status`, `createdAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `social_posts` ADD CONSTRAINT `social_posts_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
