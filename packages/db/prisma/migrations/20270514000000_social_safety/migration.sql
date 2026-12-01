-- Sprint 1: reports on social posts/comments + DSA notices, comment status, terms acceptance, one-time seller invites.
ALTER TABLE `users` ADD COLUMN `termsAcceptedAt` DATETIME(3) NULL;

ALTER TABLE `reviews` ADD COLUMN `inviteNonce` VARCHAR(32) NULL;
CREATE UNIQUE INDEX `reviews_productId_inviteNonce_key` ON `reviews`(`productId`, `inviteNonce`);

ALTER TABLE `social_post_comments` ADD COLUMN `status` ENUM('PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED', 'REMOVED', 'DELETED') NOT NULL DEFAULT 'PUBLISHED';

CREATE TABLE `social_reports` (
    `id` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NULL,
    `postId` VARCHAR(191) NULL,
    `commentId` VARCHAR(191) NULL,
    `targetUrl` VARCHAR(500) NULL,
    `reason` ENUM('SPAM', 'FAKE_OR_MISLEADING', 'CONFLICT_OF_INTEREST', 'OFF_TOPIC', 'HARASSMENT_OR_HATE', 'SEXUAL_CONTENT', 'VIOLENCE_OR_THREATS', 'PERSONAL_INFORMATION', 'INTELLECTUAL_PROPERTY', 'ILLEGAL_CONTENT', 'IMPERSONATION', 'OTHER') NOT NULL,
    `details` VARCHAR(2000) NULL,
    `noticeName` VARCHAR(120) NULL,
    `noticeEmail` VARCHAR(254) NULL,
    `weight` TINYINT NOT NULL DEFAULT 1,
    `status` ENUM('OPEN', 'ACTION_TAKEN', 'NO_ACTION', 'REJECTED') NOT NULL DEFAULT 'OPEN',
    `ipHash` CHAR(64) NULL,
    `resolutionNote` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolvedAt` DATETIME(3) NULL,
    `resolvedById` VARCHAR(191) NULL,

    UNIQUE INDEX `social_reports_reporterId_postId_key`(`reporterId`, `postId`),
    UNIQUE INDEX `social_reports_reporterId_commentId_key`(`reporterId`, `commentId`),
    INDEX `social_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `social_reports_postId_status_idx`(`postId`, `status`),
    INDEX `social_reports_commentId_status_idx`(`commentId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `social_reports` ADD CONSTRAINT `social_reports_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `social_reports` ADD CONSTRAINT `social_reports_resolvedById_fkey` FOREIGN KEY (`resolvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `social_reports` ADD CONSTRAINT `social_reports_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `social_posts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `social_reports` ADD CONSTRAINT `social_reports_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `social_post_comments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
