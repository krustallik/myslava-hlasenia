-- Short-lived, one-time contact verification (e-mail and SMS) for the public report form.
-- Raw contact values, codes and tokens are never kept in challenges or rate limits; only keyed HMAC digests are stored.
CREATE TABLE contact_verification_challenges (
  intent_id UUID PRIMARY KEY,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
  target_digest BYTEA NOT NULL CHECK (octet_length(target_digest) = 32),
  otp_digest BYTEA NOT NULL CHECK (octet_length(otp_digest) = 32),
  verification_token_digest BYTEA CHECK (
    verification_token_digest IS NULL OR octet_length(verification_token_digest) = 32
  ),
  attempt_count SMALLINT NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 5),
  send_count SMALLINT NOT NULL DEFAULT 1 CHECK (send_count BETWEEN 1 AND 3),
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((verified_at IS NULL) = (verification_token_digest IS NULL)),
  CHECK (consumed_at IS NULL OR verified_at IS NOT NULL)
);

CREATE INDEX contact_verification_challenges_expiry_idx
  ON contact_verification_challenges (expires_at);

CREATE INDEX contact_verification_challenges_target_idx
  ON contact_verification_challenges (channel, target_digest, created_at DESC);

-- Distributed fixed-window counters keyed with HMAC digests so neither raw contact nor IP is stored.
CREATE TABLE contact_verification_rate_limits (
  scope TEXT NOT NULL CHECK (
    scope IN ('send_email', 'send_phone', 'send_email_ip', 'send_phone_ip', 'verify_email', 'verify_phone', 'verify_ip')
  ),
  key_digest BYTEA NOT NULL CHECK (octet_length(key_digest) = 32),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  attempt_count INTEGER NOT NULL CHECK (attempt_count > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (scope, key_digest)
);

CREATE INDEX contact_verification_rate_limits_updated_idx
  ON contact_verification_rate_limits (updated_at);

-- Ephemeral outbox so the internet-isolated backend hands OTP deliveries to the mailer worker.
-- Recipient and code are cleared as soon as the worker finishes attempting delivery.
CREATE TABLE contact_verification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
  recipient TEXT,
  code TEXT,
  locale TEXT NOT NULL CHECK (locale IN ('sk', 'en')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX contact_verification_deliveries_pending_idx
  ON contact_verification_deliveries (created_at)
  WHERE status = 'pending';

-- Existing installations had contact_checks meaning format validation (default true/true).
-- Format validation is now always active; contact_checks controls OTP verification (off until enabled).
DELETE FROM app_settings WHERE key = 'contact_checks';
