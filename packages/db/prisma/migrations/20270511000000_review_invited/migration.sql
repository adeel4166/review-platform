-- Phase 3: reviews written through a business's invite link carry a public "Invited by the business" label.
ALTER TABLE `reviews` ADD COLUMN `invited` BOOLEAN NOT NULL DEFAULT false;
