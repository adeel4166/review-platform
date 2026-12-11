-- Admin console: seller consumer warning, site settings, announcements.
ALTER TABLE `sellers` ADD COLUMN `warningText` VARCHAR(500) NULL, ADD COLUMN `warningAt` DATETIME(3) NULL;

CREATE TABLE `site_settings` (
  `key` VARCHAR(64) NOT NULL,
  `value` JSON NOT NULL,
  `updatedById` VARCHAR(191) NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `announcements` (
  `id` VARCHAR(191) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `body` VARCHAR(1000) NOT NULL,
  `url` VARCHAR(500) NULL,
  `audience` VARCHAR(16) NOT NULL,
  `recipients` INTEGER NOT NULL DEFAULT 0,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `announcements_createdAt_idx`(`createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
