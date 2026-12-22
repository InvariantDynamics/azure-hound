CREATE TABLE IF NOT EXISTS investigation_cases (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('suspicious-email', 'suspicious-url', 'account-compromise', 'endpoint-alert', 'cloudflare-waf', 'azure-exposure', 'data-exfiltration', 'unknown')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'informational')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'triaging', 'investigating', 'waiting-approval', 'resolved', 'closed', 'cancelled')),
  title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
  description TEXT,
  ticket_id TEXT,
  scope JSONB NOT NULL DEFAULT '{}'::jsonb,
  swarm_run_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS investigation_cases_status_idx ON investigation_cases(status);
CREATE INDEX IF NOT EXISTS investigation_cases_type_idx ON investigation_cases(type);
CREATE INDEX IF NOT EXISTS investigation_cases_created_at_idx ON investigation_cases(created_at DESC);
CREATE INDEX IF NOT EXISTS investigation_cases_ticket_id_idx ON investigation_cases(ticket_id) WHERE ticket_id IS NOT NULL;
