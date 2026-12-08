-- XWELIO SERVICES — schéma D1 de référence.
-- Pour une base neuve : exécuter ce fichier, puis migrations/0002_client_accounts.sql
-- et migrations/0003_partner_accounts.sql.
-- Pour la base de production existante : ne pas réexécuter ce fichier et ne supprimer aucune table.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  business_name TEXT,
  phone TEXT NOT NULL,
  whatsapp TEXT,
  email TEXT,
  category TEXT NOT NULL,
  specialty TEXT NOT NULL,
  description TEXT,
  city TEXT NOT NULL,
  district TEXT,
  photo_url TEXT,
  price_info TEXT,
  availability TEXT,
  provider_type TEXT NOT NULL DEFAULT 'professional',
  is_available_for_delivery INTEGER NOT NULL DEFAULT 0 CHECK(is_available_for_delivery IN (0,1)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS provider_applications (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  business_name TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  category TEXT NOT NULL,
  specialty TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','under_review','approved','rejected')),
  rccm TEXT,
  business_address TEXT,
  ifu TEXT,
  categories_json TEXT,
  category_details_json TEXT,
  media_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  customer_email TEXT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL,
  specialty TEXT,
  description TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  provider_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accommodations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT,
  description TEXT,
  photo_url TEXT,
  price_amount INTEGER,
  price_period TEXT NOT NULL DEFAULT 'month',
  contact_phone TEXT,
  is_available INTEGER NOT NULL DEFAULT 1 CHECK(is_available IN (0,1)),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS directory_listings (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  category TEXT NOT NULL,
  specialty TEXT,
  description TEXT,
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  website TEXT,
  source_url TEXT,
  city TEXT NOT NULL,
  district TEXT,
  coverage_areas TEXT,
  photo_url TEXT,
  availability_status TEXT NOT NULL DEFAULT 'Disponibilité à confirmer',
  verification_status TEXT NOT NULL DEFAULT 'À vérifier',
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  is_xwelio_partner INTEGER NOT NULL DEFAULT 0 CHECK(is_xwelio_partner IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_public ON directory_listings(is_published,category,city);
CREATE INDEX IF NOT EXISTS idx_providers_public ON providers(status,category,city);
CREATE INDEX IF NOT EXISTS idx_provider_applications_created ON provider_applications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_requests_created ON service_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_requests_customer ON service_requests(customer_id);
CREATE INDEX IF NOT EXISTS idx_accommodations_public ON accommodations(is_published,is_available,city);
CREATE TABLE IF NOT EXISTS admin_magic_links (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  request_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admin_magic_links_expiry ON admin_magic_links(expires_at);
CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry ON admin_sessions(expires_at);
CREATE TABLE IF NOT EXISTS admin_push_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  public_key TEXT NOT NULL,
  private_jwk TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS admin_push_subscriptions (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  device_label TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
