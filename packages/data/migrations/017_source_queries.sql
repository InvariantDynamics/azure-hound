CREATE TABLE IF NOT EXISTS source_queries (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES investigation_cases(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('defender', 'purview', 'exchange', 'proofpoint', 'okta', 'cloudflare', 'crowdstrike', 'zscaler', 'azure', 'osint', 'internal-docs')),
  query TEXT NOT NULL CHECK (length(btrim(query)) > 0),
  parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor TEXT NOT NULL CHECK (length(btrim(actor)) > 0),
  result_count INTEGER,
  executed_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS tool_invocations (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES investigation_cases(id) ON DELETE CASCADE,
  source_query_id TEXT REFERENCES source_queries(id) ON DELETE SET NULL,
  tool_name TEXT NOT NULL CHECK (length(btrim(tool_name)) > 0),
  tool_category TEXT NOT NULL CHECK (tool_category IN ('defender', 'purview', 'exchange', 'proofpoint', 'okta', 'cloudflare', 'crowdstrike', 'zscaler', 'azure', 'osint', 'internal-docs')),
  requested_by TEXT NOT NULL CHECK (length(btrim(requested_by)) > 0),
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'blocked')),
  input_summary TEXT NOT NULL,
  output_evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  error TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS source_queries_case_id_idx ON source_queries(case_id);
CREATE INDEX IF NOT EXISTS source_queries_source_idx ON source_queries(source);
CREATE INDEX IF NOT EXISTS source_queries_executed_at_idx ON source_queries(executed_at DESC);
CREATE INDEX IF NOT EXISTS tool_invocations_case_id_idx ON tool_invocations(case_id);
CREATE INDEX IF NOT EXISTS tool_invocations_tool_name_idx ON tool_invocations(tool_name);
CREATE INDEX IF NOT EXISTS tool_invocations_status_idx ON tool_invocations(status);
