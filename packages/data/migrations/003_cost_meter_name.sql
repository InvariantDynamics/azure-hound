ALTER TABLE cost_facts_daily
ADD COLUMN IF NOT EXISTS meter_name TEXT NOT NULL DEFAULT 'Unknown';

DROP INDEX IF EXISTS cost_facts_daily_uniqueness_idx;

CREATE UNIQUE INDEX IF NOT EXISTS cost_facts_daily_uniqueness_idx
  ON cost_facts_daily(date, subscription_id, COALESCE(resource_id, ''), service_name, meter_category, meter_name, currency);
