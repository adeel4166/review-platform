-- CreateTable: social_post_bookmarks (ApexFans/Instagram-style Saved Posts)
CREATE TABLE `social_post_bookmarks` (
    `postId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `social_post_bookmarks_userId_createdAt_idx`(`userId`, `createdAt` DESC),
    PRIMARY KEY (`postId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKeys
ALTER TABLE `social_post_bookmarks` ADD CONSTRAINT `social_post_bookmarks_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `social_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `social_post_bookmarks` ADD CONSTRAINT `social_post_bookmarks_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
