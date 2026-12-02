-- XWELIO migration 0004 : montants, commissions et suivi
-- À exécuter UNE SEULE FOIS sur la base D1 de production.

ALTER TABLE service_requests ADD COLUMN reference TEXT;
ALTER TABLE service_requests ADD COLUMN amount_xof INTEGER;
ALTER TABLE service_requests ADD COLUMN commission_xof INTEGER;
ALTER TABLE service_requests ADD COLUMN partner_status TEXT DEFAULT 'pending';
ALTER TABLE service_requests ADD COLUMN payment_status TEXT DEFAULT 'unpaid';
ALTER TABLE service_requests ADD COLUMN payment_method TEXT;
ALTER TABLE service_requests ADD COLUMN accepted_at TEXT;
ALTER TABLE service_requests ADD COLUMN completed_at TEXT;
ALTER TABLE service_requests ADD COLUMN updated_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_requests_reference ON service_requests(reference);
CREATE TABLE IF NOT EXISTS provider_commissions (
 id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL UNIQUE,
 provider_id TEXT NOT NULL,
 amount_xof INTEGER NOT NULL,
 commission_xof INTEGER NOT NULL,
 provider_amount_xof INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'due',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_provider_commissions_provider ON provider_commissions(provider_id,status);
CREATE INDEX IF NOT EXISTS idx_provider_commissions_status ON provider_commissions(status);
