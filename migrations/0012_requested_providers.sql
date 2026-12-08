-- Preserve the professional the customer selected, including public directory
-- listings that are not yet XWELIO partner accounts.
ALTER TABLE service_requests ADD COLUMN requested_provider_id TEXT;
ALTER TABLE service_requests ADD COLUMN requested_provider_kind TEXT;
ALTER TABLE service_requests ADD COLUMN requested_provider_name TEXT;
CREATE INDEX IF NOT EXISTS idx_service_requests_requested_provider
  ON service_requests(requested_provider_id);
