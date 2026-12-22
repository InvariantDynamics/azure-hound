CREATE TABLE IF NOT EXISTS provider_findings (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  account_id TEXT NOT NULL,
  resource_external_id TEXT NOT NULL,
  finding_key TEXT NOT NULL,
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (
    severity IN ('Critical', 'High', 'Medium', 'Low', 'Informational', 'Unknown')
  ),
  status TEXT NOT NULL CHECK (length(btrim(status)) > 0),
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  remediation_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  first_seen_at TIMESTAMPTZ NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS provider_findings_provider_idx ON provider_findings(provider);
CREATE INDEX IF NOT EXISTS provider_findings_account_id_idx ON provider_findings(account_id);
CREATE INDEX IF NOT EXISTS provider_findings_resource_external_id_idx ON provider_findings(resource_external_id);
CREATE INDEX IF NOT EXISTS provider_findings_finding_key_idx ON provider_findings(finding_key);
CREATE INDEX IF NOT EXISTS provider_findings_observed_at_idx ON provider_findings(observed_at DESC);
