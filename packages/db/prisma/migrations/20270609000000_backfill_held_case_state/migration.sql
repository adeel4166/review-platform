-- Data only, no schema change. Before this release the M6 hold (T4/R4) moved a case to lane HOLD but left the legacy
-- `state` at PENDING, so held reviews/replies never reached the admin "Waiting for you" queue, badges or decide API.
-- The code now sets state NEEDS_HUMAN on hold; this brings cases still waiting in a hold into line. Idempotent.
-- ESCALATED (zero-tolerance legal hold) and RESOLVED cases are left alone.
UPDATE `moderation_cases`
SET `state` = 'NEEDS_HUMAN'
WHERE `state` = 'PENDING'
  AND `lane` = 'HOLD'
  AND `status` IN ('OPEN', 'IN_REVIEW');
