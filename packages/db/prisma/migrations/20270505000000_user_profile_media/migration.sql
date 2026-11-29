-- AlterTable: add Cloudinary avatarKey and coverKey to users
ALTER TABLE `users`
    ADD COLUMN `avatarKey` VARCHAR(255) NULL,
    ADD COLUMN `coverKey` VARCHAR(255) NULL;
