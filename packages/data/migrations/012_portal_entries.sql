CREATE TABLE IF NOT EXISTS portal_entries (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL CHECK (length(btrim(key)) > 0),
  title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
  provider TEXT NOT NULL CHECK (length(btrim(provider)) > 0),
  category TEXT NOT NULL CHECK (length(btrim(category)) > 0),
  url_template TEXT NOT NULL CHECK (length(btrim(url_template)) > 0),
  persona TEXT,
  required_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_pim_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS portal_entries_key_uidx ON portal_entries(key);
CREATE INDEX IF NOT EXISTS portal_entries_provider_idx ON portal_entries(provider);
CREATE INDEX IF NOT EXISTS portal_entries_category_idx ON portal_entries(category);
CREATE INDEX IF NOT EXISTS portal_entries_provider_category_idx ON portal_entries(provider, category);
