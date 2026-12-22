CREATE TABLE IF NOT EXISTS investigation_seeds (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES investigation_cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('email', 'url', 'user', 'ip', 'domain', 'resource', 'alert', 'file', 'custom')),
  value TEXT NOT NULL CHECK (length(btrim(value)) > 0),
  source TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  observed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS investigation_seeds_case_id_idx ON investigation_seeds(case_id);
CREATE INDEX IF NOT EXISTS investigation_seeds_kind_idx ON investigation_seeds(kind);
CREATE INDEX IF NOT EXISTS investigation_seeds_observed_at_idx ON investigation_seeds(observed_at DESC);
