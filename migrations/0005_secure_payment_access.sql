-- Store only a hash of the per-request guest payment access token.
ALTER TABLE service_requests ADD COLUMN payment_access_token_hash TEXT;
