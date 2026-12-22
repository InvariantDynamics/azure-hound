CREATE TABLE IF NOT EXISTS evidence_items (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES investigation_cases(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('defender', 'purview', 'exchange', 'proofpoint', 'okta', 'cloudflare', 'crowdstrike', 'zscaler', 'azure', 'osint', 'internal-docs')),
  source_query_id TEXT,
  tool_invocation_id TEXT,
  agent_id TEXT,
  type TEXT NOT NULL CHECK (length(btrim(type)) > 0),
  title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
  content JSONB NOT NULL,
  summary TEXT,
  sensitivity TEXT NOT NULL CHECK (sensitivity IN ('public', 'internal', 'confidential', 'restricted')),
  confidence TEXT NOT NULL CHECK (confidence IN ('low', 'medium', 'high', 'confirmed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  observed_at TIMESTAMPTZ NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS evidence_items_case_id_idx ON evidence_items(case_id);
CREATE INDEX IF NOT EXISTS evidence_items_source_idx ON evidence_items(source);
CREATE INDEX IF NOT EXISTS evidence_items_agent_id_idx ON evidence_items(agent_id) WHERE agent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS evidence_items_captured_at_idx ON evidence_items(captured_at DESC);
