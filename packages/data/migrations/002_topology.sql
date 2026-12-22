CREATE TABLE IF NOT EXISTS topology_edges (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  type TEXT NOT NULL,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS topology_edges_from_idx ON topology_edges(from_id);
CREATE INDEX IF NOT EXISTS topology_edges_to_idx ON topology_edges(to_id);
CREATE INDEX IF NOT EXISTS topology_edges_type_idx ON topology_edges(type);
