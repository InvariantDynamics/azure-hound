CREATE TABLE IF NOT EXISTS evidence_entities (
  id TEXT PRIMARY KEY,
  evidence_id TEXT NOT NULL REFERENCES evidence_items(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('user', 'email', 'ip', 'domain', 'url', 'file', 'hash', 'resource', 'alert', 'custom')),
  value TEXT NOT NULL CHECK (length(btrim(value)) > 0),
  confidence TEXT NOT NULL CHECK (confidence IN ('low', 'medium', 'high', 'confirmed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS evidence_entities_evidence_id_idx ON evidence_entities(evidence_id);
CREATE INDEX IF NOT EXISTS evidence_entities_kind_idx ON evidence_entities(kind);
CREATE INDEX IF NOT EXISTS evidence_entities_value_idx ON evidence_entities(value);
