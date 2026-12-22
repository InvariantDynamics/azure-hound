CREATE TABLE IF NOT EXISTS provider_credentials (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider TEXT NOT NULL,
  profile_type TEXT NOT NULL,
  display_name TEXT,
  tenant_id TEXT,
  account_id TEXT,
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  secret_ref TEXT NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS provider_credentials_provider_idx
  ON provider_credentials(provider);

CREATE INDEX IF NOT EXISTS provider_credentials_profile_type_idx
  ON provider_credentials(profile_type);

CREATE INDEX IF NOT EXISTS provider_credentials_tenant_idx
  ON provider_credentials(tenant_id);

CREATE INDEX IF NOT EXISTS provider_credentials_account_idx
  ON provider_credentials(account_id);
