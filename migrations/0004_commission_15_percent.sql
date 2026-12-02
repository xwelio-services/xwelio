-- XWELIO SERVICES — commission partenaire de 15 %, migration additive.
-- À exécuter une seule fois sur la base D1 de production avant le Worker mis à jour.
CREATE TABLE IF NOT EXISTS service_commissions (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES service_requests(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL REFERENCES providers(id),
  customer_id TEXT REFERENCES client_accounts(id),
  amount_total INTEGER NOT NULL CHECK(amount_total > 0),
  commission_rate REAL NOT NULL DEFAULT 15 CHECK(commission_rate = 15),
  commission_amount INTEGER NOT NULL CHECK(commission_amount >= 0),
  partner_net_amount INTEGER NOT NULL CHECK(partner_net_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending_customer_confirmation'
    CHECK(status IN ('pending_customer_confirmation','pending_admin_confirmation','due','paid','disputed','refunded')),
  customer_confirmed_at TEXT,
  paid_at TEXT,
  payment_reference TEXT,
  admin_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_service_commissions_status ON service_commissions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_commissions_provider ON service_commissions(provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_commissions_customer ON service_commissions(customer_id, created_at DESC);
