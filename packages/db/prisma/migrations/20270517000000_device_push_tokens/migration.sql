-- T40: mobile push. FCM tokens per user + a marker so the worker pushes each notification once.
CREATE TABLE `device_push_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `token` VARCHAR(512) NOT NULL,
    `platform` VARCHAR(16) NOT NULL,
    `locale` VARCHAR(8) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `device_push_tokens_token_key`(`token`),
    INDEX `device_push_tokens_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `device_push_tokens` ADD CONSTRAINT `device_push_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing rows are marked as pushed so turning push on does not send a backlog.
ALTER TABLE `notifications` ADD COLUMN `pushedAt` DATETIME(3) NULL;
UPDATE `notifications` SET `pushedAt` = `createdAt`;
CREATE INDEX `notifications_pushedAt_createdAt_idx` ON `notifications`(`pushedAt`, `createdAt`);
