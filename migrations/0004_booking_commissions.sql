-- XWELIO migration 0004 : montants, commissions et suivi
-- La table provider_commissions existait déjà en production avec les colonnes
-- service_request_id, gross_amount_fcfa, commission_rate, commission_amount_fcfa,
-- provider_net_amount_fcfa, service_status, payment_status et commission_status.
-- Cette migration conserve cette structure historique.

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
 service_request_id TEXT NOT NULL UNIQUE,
 provider_id TEXT NOT NULL,
 gross_amount_fcfa INTEGER NOT NULL DEFAULT 0,
 commission_rate REAL NOT NULL DEFAULT 15,
 commission_amount_fcfa INTEGER NOT NULL DEFAULT 0,
 provider_net_amount_fcfa INTEGER NOT NULL DEFAULT 0,
 service_status TEXT NOT NULL DEFAULT 'pending',
 payment_status TEXT NOT NULL DEFAULT 'unpaid',
 commission_status TEXT NOT NULL DEFAULT 'not_due',
 completed_at TEXT,
 paid_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_provider_commissions_provider ON provider_commissions(provider_id,commission_status);
CREATE INDEX IF NOT EXISTS idx_provider_commissions_status ON provider_commissions(commission_status);
