-- Keep every FedaPay transaction so declined or cancelled payments can be
-- retried without losing the status of the previous transaction.
CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  service_request_id TEXT NOT NULL,
  transaction_id TEXT NOT NULL UNIQUE,
  amount_xof INTEGER NOT NULL,
  payment_method TEXT,
  provider_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_request_created
  ON payment_attempts(service_request_id, created_at DESC);
