-- New-account profile setup (Instagram-style). Existing accounts count as set up, so only new sign-ups see /welcome.
ALTER TABLE `users` ADD COLUMN `profileCompletedAt` DATETIME(3) NULL AFTER `handleChangedAt`;
UPDATE `users` SET `profileCompletedAt` = `createdAt` WHERE `profileCompletedAt` IS NULL;
