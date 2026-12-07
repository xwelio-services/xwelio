-- Compatibility with the features already visible on xwelio.bj.
-- These columns/table were verified in production on 2026-12-07.
-- Fresh databases: run once. Existing databases: inspect first and SKIP
-- statements whose columns/table already exist; never replay ALTER blindly.
ALTER TABLE customer_accounts ADD COLUMN address TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN district TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN city TEXT NOT NULL DEFAULT '';
ALTER TABLE service_requests ADD COLUMN requested_date TEXT;
ALTER TABLE service_requests ADD COLUMN requested_time TEXT;
ALTER TABLE service_requests ADD COLUMN cancellation_reason TEXT;
CREATE TABLE IF NOT EXISTS customer_password_resets (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(customer_id) REFERENCES customer_accounts(id) ON DELETE CASCADE
);
