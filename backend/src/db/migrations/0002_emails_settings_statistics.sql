-- What the town part asked for after its first look at the application.

-- ---- Reports ----

-- The foot of a pole is no longer a kind of its own.
UPDATE reports SET category = 'damaged_pole', version = version + 1 WHERE category = 'damaged_base';

-- The office may switch off the check of a phone number or of an e-mail. The form then takes any text, or none.
ALTER TABLE reports
  DROP CONSTRAINT reports_check5,
  DROP CONSTRAINT reports_contact_phone_check,
  ADD CONSTRAINT reports_contact_phone_check CHECK (char_length(contact_phone) <= 60);

-- ---- E-mails to residents ----

-- What is waiting to be sent and what was. The address and the words are read from the report at the moment an e-mail
-- leaves, so there is no personal data here.
CREATE TABLE report_emails (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  kind VARCHAR(12) NOT NULL CHECK (kind IN ('received', 'resolved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts SMALLINT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  -- The answer of the mail server as a code, never its text: that repeats the address.
  error VARCHAR(40),
  CHECK (sent_at IS NULL OR failed_at IS NULL)
);
CREATE INDEX report_emails_report_idx ON report_emails (report_id, id);
CREATE INDEX report_emails_waiting_idx ON report_emails (next_attempt_at) WHERE sent_at IS NULL AND failed_at IS NULL;

-- ---- Statistics ----

-- How many times the public site was opened. Only a number for a day: nothing about who it was.
CREATE TABLE site_visits (
  day DATE PRIMARY KEY,
  visits INTEGER NOT NULL CHECK (visits > 0)
);

-- ---- Administrators ----

-- How an administrator arranged the pages for themself.
CREATE TABLE admin_preferences (
  admin_id INTEGER PRIMARY KEY REFERENCES admins(id) ON DELETE CASCADE,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
