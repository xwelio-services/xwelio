ALTER TABLE service_requests ADD COLUMN fulfillment_status TEXT NOT NULL DEFAULT 'awaiting_provider';
ALTER TABLE service_requests ADD COLUMN fulfillment_sent_at TEXT;
ALTER TABLE service_requests ADD COLUMN fulfillment_accepted_at TEXT;
ALTER TABLE service_requests ADD COLUMN fulfillment_confirmed_at TEXT;
ALTER TABLE service_requests ADD COLUMN fulfillment_updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_service_requests_paid_fulfillment
  ON service_requests(payment_status,fulfillment_status,created_at DESC);
