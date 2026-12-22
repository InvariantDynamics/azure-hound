CREATE TABLE IF NOT EXISTS risk_assessment_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id TEXT NOT NULL,
  subscription_id TEXT,
  scope_label TEXT NOT NULL,
  assessment JSONB NOT NULL,
  narrative JSONB,
  narrative_status TEXT NOT NULL DEFAULT 'not-configured',
  narrative_error TEXT,
  llm_provider TEXT,
  llm_model TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS risk_assessment_snapshots_scope_idx
  ON risk_assessment_snapshots(tenant_id, subscription_id, created_at DESC);

CREATE INDEX IF NOT EXISTS risk_assessment_snapshots_created_idx
  ON risk_assessment_snapshots(created_at DESC);
