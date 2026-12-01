-- Phase 4: provider billing (Safepay first). Checkouts/subscriptions per business and an idempotent webhook event log.
CREATE TABLE `billing_subscriptions` (
    `id` VARCHAR(191) NOT NULL,
    `sellerId` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(16) NOT NULL,
    `reference` VARCHAR(64) NOT NULL,
    `providerSubscriptionId` VARCHAR(128) NULL,
    `planId` VARCHAR(128) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'CHECKOUT_STARTED',
    `lastPaidAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `billing_subscriptions_reference_key`(`reference`),
    UNIQUE INDEX `billing_subscriptions_providerSubscriptionId_key`(`providerSubscriptionId`),
    INDEX `billing_subscriptions_sellerId_createdAt_idx`(`sellerId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `billing_events` (
    `id` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(16) NOT NULL,
    `providerEventId` VARCHAR(128) NOT NULL,
    `type` VARCHAR(64) NOT NULL,
    `subscriptionId` VARCHAR(191) NULL,
    `outcome` VARCHAR(16) NOT NULL,
    `payload` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `billing_events_provider_providerEventId_key`(`provider`, `providerEventId`),
    INDEX `billing_events_outcome_createdAt_idx`(`outcome`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `billing_subscriptions` ADD CONSTRAINT `billing_subscriptions_sellerId_fkey` FOREIGN KEY (`sellerId`) REFERENCES `sellers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
