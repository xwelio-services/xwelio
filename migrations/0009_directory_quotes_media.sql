-- Additive only: provider quote requests and real establishment photos.
-- Safe to run more than once; no existing table or record is modified.
CREATE TABLE IF NOT EXISTS provider_quote_requests (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  listing_id TEXT,
  provider_id TEXT,
  provider_name TEXT NOT NULL,
  provider_email TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'sent',
  quoted_amount_xof INTEGER,
  provider_message TEXT,
  email_sent INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  responded_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_provider_quotes_request ON provider_quote_requests(request_id,created_at);
CREATE TABLE IF NOT EXISTS directory_media (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  object_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'admin',
  status TEXT NOT NULL DEFAULT 'approved',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_directory_media_listing ON directory_media(listing_id,status,created_at);
-- Personal payment link sent by e-mail when XWELIO SERVICES confirms the final price.
ALTER TABLE service_requests ADD COLUMN payment_link_token_hash TEXT;
