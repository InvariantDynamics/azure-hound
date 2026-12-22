CREATE TABLE IF NOT EXISTS provider_resources (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  external_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  tenant_id TEXT,
  subscription_id TEXT,
  zone_id TEXT,
  resource_group TEXT,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  region TEXT,
  tags JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw JSONB,
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS provider_resources_provider_idx ON provider_resources(provider);
CREATE INDEX IF NOT EXISTS provider_resources_external_id_idx ON provider_resources(external_id);
CREATE INDEX IF NOT EXISTS provider_resources_account_id_idx ON provider_resources(account_id);
