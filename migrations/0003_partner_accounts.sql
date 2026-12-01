-- XWELIO — comptes partenaires et activation à usage unique.
-- Migration additive : ne supprime et ne modifie aucune table existante.
CREATE TABLE IF NOT EXISTS partner_accounts (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL UNIQUE,
  provider_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_salt TEXT,
  password_hash TEXT,
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS partner_activation_tokens (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS partner_sessions (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_partner_accounts_email ON partner_accounts(email);
CREATE INDEX IF NOT EXISTS idx_partner_activation_token ON partner_activation_tokens(token_hash, expires_at);
CREATE INDEX IF NOT EXISTS idx_partner_sessions_token ON partner_sessions(token_hash, expires_at);
CREATE INDEX IF NOT EXISTS idx_partner_sessions_partner ON partner_sessions(partner_id);
