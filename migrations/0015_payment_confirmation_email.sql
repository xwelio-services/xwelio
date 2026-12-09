-- Track the single XWELIO receipt sent after a provider-confirmed payment.
ALTER TABLE service_requests ADD COLUMN payment_confirmation_email_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE service_requests ADD COLUMN payment_confirmation_email_attempted_at TEXT;
ALTER TABLE service_requests ADD COLUMN payment_confirmation_email_sent_at TEXT;
