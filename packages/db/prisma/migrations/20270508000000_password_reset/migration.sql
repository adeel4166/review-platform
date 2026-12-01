-- Phase 1: forgot-password tokens reuse the single-use email token table (ADR-0016 pattern).
ALTER TABLE `email_verification_tokens`
    MODIFY `purpose` ENUM('ACCOUNT_EMAIL', 'CLAIM_BUSINESS_EMAIL', 'PASSWORD_RESET') NOT NULL;
