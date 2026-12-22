CREATE TABLE IF NOT EXISTS action_proposals (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES investigation_cases(id) ON DELETE CASCADE,
  proposed_by_agent TEXT NOT NULL CHECK (length(btrim(proposed_by_agent)) > 0),
  action_type TEXT NOT NULL CHECK (action_type IN ('block-sender', 'block-url', 'purge-message', 'quarantine-release', 'disable-account', 'force-password-reset', 'isolate-device', 'cloudflare-waf-rule', 'cloudflare-gateway-block', 'azure-remediation', 'create-detection')),
  risk TEXT NOT NULL CHECK (risk IN ('low', 'medium', 'high', 'critical')),
  requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  required_role TEXT,
  required_pim_role TEXT,
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) > 0),
  supporting_evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  execution_status TEXT NOT NULL DEFAULT 'proposed' CHECK (execution_status IN ('proposed', 'approved', 'rejected', 'executed', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT
);

CREATE INDEX IF NOT EXISTS action_proposals_case_id_idx ON action_proposals(case_id);
CREATE INDEX IF NOT EXISTS action_proposals_status_idx ON action_proposals(execution_status);
CREATE INDEX IF NOT EXISTS action_proposals_action_type_idx ON action_proposals(action_type);
