CREATE TABLE IF NOT EXISTS provider_accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider TEXT NOT NULL,
  account_id TEXT NOT NULL,
  tenant_id TEXT,
  display_name TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS provider_accounts_provider_idx
  ON provider_accounts(provider);

CREATE INDEX IF NOT EXISTS provider_accounts_account_idx
  ON provider_accounts(account_id);

CREATE INDEX IF NOT EXISTS provider_accounts_tenant_idx
  ON provider_accounts(tenant_id);
