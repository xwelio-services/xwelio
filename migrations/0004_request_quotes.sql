-- XWELIO SERVICES — migration 0004 : devis et validation client.
-- À appliquer une seule fois sur la base D1 après sauvegarde.
ALTER TABLE service_requests ADD COLUMN quote_amount INTEGER;
ALTER TABLE service_requests ADD COLUMN quote_currency TEXT NOT NULL DEFAULT 'XOF';
ALTER TABLE service_requests ADD COLUMN quote_note TEXT;
ALTER TABLE service_requests ADD COLUMN quote_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE service_requests ADD COLUMN quoted_at TEXT;
ALTER TABLE service_requests ADD COLUMN quote_decided_at TEXT;
