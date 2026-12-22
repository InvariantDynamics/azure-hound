CREATE TABLE IF NOT EXISTS security_scores (
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  current_score NUMERIC(12,4) NOT NULL,
  max_score NUMERIC(12,4) NOT NULL,
  percentage NUMERIC(7,4),
  observed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subscription_id, source)
);

CREATE INDEX IF NOT EXISTS security_scores_observed_idx ON security_scores(observed_at DESC);

CREATE TABLE IF NOT EXISTS security_findings (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  resource_id TEXT,
  resource_group TEXT,
  resource_name TEXT,
  category TEXT NOT NULL,
  source TEXT NOT NULL,
  severity TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  recommendation TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  observed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS security_findings_subscription_idx ON security_findings(subscription_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS security_findings_severity_idx ON security_findings(severity, observed_at DESC);
CREATE INDEX IF NOT EXISTS security_findings_category_idx ON security_findings(category, observed_at DESC);
CREATE INDEX IF NOT EXISTS security_findings_resource_idx ON security_findings(resource_id);
