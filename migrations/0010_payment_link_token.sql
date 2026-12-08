-- Additive: personal payment link sent by e-mail when XWELIO SERVICES confirms the final price.
-- Applied once; the deploy workflow skips it when the column already exists.
ALTER TABLE service_requests ADD COLUMN payment_link_token_hash TEXT;
