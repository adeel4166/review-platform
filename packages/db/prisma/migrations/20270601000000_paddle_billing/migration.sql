-- Paddle Billing replaces Stripe and Safepay. Existing rows keep their provider; new rows use provider = 'PADDLE'.
ALTER TABLE `billing_subscriptions`
  ADD COLUMN `planType` VARCHAR(8) NULL AFTER `status`,
  ADD COLUMN `providerCustomerId` VARCHAR(64) NULL AFTER `planType`,
  ADD COLUMN `currentPeriodEnd` DATETIME(3) NULL AFTER `providerCustomerId`,
  ADD COLUMN `cancelAt` DATETIME(3) NULL AFTER `currentPeriodEnd`;
