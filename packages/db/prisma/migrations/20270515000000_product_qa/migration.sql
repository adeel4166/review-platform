-- Sprint 2: product questions & answers, Q&A reports, two notification types.
ALTER TABLE `notifications` MODIFY `type` ENUM('CONTENT_HELD', 'CONTENT_REJECTED', 'CONTENT_REMOVED', 'CONTENT_RESTORED', 'MEDIA_REJECTED', 'APPEAL_RECEIVED', 'APPEAL_DECIDED', 'ENFORCEMENT_ISSUED', 'SECURITY_ALERT', 'PROOF_VERIFIED', 'PROOF_REJECTED', 'VERIFIED_LABEL_REVOKED', 'REVIEW_PUBLISHED', 'REVIEW_VOTED_HELPFUL', 'SELLER_REPLIED', 'NEW_FOLLOWER', 'POST_LIKED', 'POST_COMMENTED', 'FOLLOWED_PRODUCT_REVIEWED', 'REPORT_RESOLVED', 'CLAIM_VERIFIED', 'CLAIM_REJECTED', 'SYSTEM_ANNOUNCEMENT', 'QUESTION_ASKED', 'QUESTION_ANSWERED') NOT NULL;
ALTER TABLE `notification_preferences` MODIFY `type` ENUM('CONTENT_HELD', 'CONTENT_REJECTED', 'CONTENT_REMOVED', 'CONTENT_RESTORED', 'MEDIA_REJECTED', 'APPEAL_RECEIVED', 'APPEAL_DECIDED', 'ENFORCEMENT_ISSUED', 'SECURITY_ALERT', 'PROOF_VERIFIED', 'PROOF_REJECTED', 'VERIFIED_LABEL_REVOKED', 'REVIEW_PUBLISHED', 'REVIEW_VOTED_HELPFUL', 'SELLER_REPLIED', 'NEW_FOLLOWER', 'POST_LIKED', 'POST_COMMENTED', 'FOLLOWED_PRODUCT_REVIEWED', 'REPORT_RESOLVED', 'CLAIM_VERIFIED', 'CLAIM_REJECTED', 'SYSTEM_ANNOUNCEMENT', 'QUESTION_ASKED', 'QUESTION_ANSWERED') NOT NULL;

CREATE TABLE `product_questions` (
    `id` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `status` ENUM('PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED', 'REMOVED', 'DELETED') NOT NULL DEFAULT 'PUBLISHED',
    `answersCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `product_questions_productId_status_createdAt_idx`(`productId`, `status`, `createdAt` DESC),
    INDEX `product_questions_authorId_idx`(`authorId`),
    INDEX `product_questions_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_answers` (
    `id` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `asSeller` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED', 'REMOVED', 'DELETED') NOT NULL DEFAULT 'PUBLISHED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `product_answers_questionId_status_createdAt_idx`(`questionId`, `status`, `createdAt`),
    INDEX `product_answers_authorId_idx`(`authorId`),
    INDEX `product_answers_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `product_questions` ADD CONSTRAINT `product_questions_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `product_questions` ADD CONSTRAINT `product_questions_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `product_answers` ADD CONSTRAINT `product_answers_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `product_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `product_answers` ADD CONSTRAINT `product_answers_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `social_reports` ADD COLUMN `questionId` VARCHAR(191) NULL, ADD COLUMN `answerId` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `social_reports_reporterId_questionId_key` ON `social_reports`(`reporterId`, `questionId`);
CREATE UNIQUE INDEX `social_reports_reporterId_answerId_key` ON `social_reports`(`reporterId`, `answerId`);
CREATE INDEX `social_reports_questionId_status_idx` ON `social_reports`(`questionId`, `status`);
CREATE INDEX `social_reports_answerId_status_idx` ON `social_reports`(`answerId`, `status`);
ALTER TABLE `social_reports` ADD CONSTRAINT `social_reports_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `product_questions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `social_reports` ADD CONSTRAINT `social_reports_answerId_fkey` FOREIGN KEY (`answerId`) REFERENCES `product_answers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
