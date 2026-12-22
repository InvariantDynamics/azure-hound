CREATE TABLE IF NOT EXISTS provider_evidence_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  source TEXT NOT NULL,
  event_type TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  subject JSONB,
  actor JSONB,
  target JSONB,
  ip TEXT,
  domain TEXT,
  url TEXT,
  resource_external_id TEXT NOT NULL,
  correlation_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  severity TEXT NOT NULL CHECK (
    severity IN ('Critical', 'High', 'Medium', 'Low', 'Informational', 'Unknown')
  ),
  raw JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS provider_evidence_events_provider_idx ON provider_evidence_events(provider);
CREATE INDEX IF NOT EXISTS provider_evidence_events_event_type_idx ON provider_evidence_events(event_type);
CREATE INDEX IF NOT EXISTS provider_evidence_events_resource_external_id_idx ON provider_evidence_events(resource_external_id);
CREATE INDEX IF NOT EXISTS provider_evidence_events_occurred_at_idx ON provider_evidence_events(occurred_at DESC);
