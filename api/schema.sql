CREATE TABLE IF NOT EXISTS clients (
  organization_id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'annual_member',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_events (
  id BIGSERIAL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  organization_id UUID NOT NULL,
  instance_code TEXT NOT NULL,
  user_id UUID NOT NULL,
  user_label TEXT NOT NULL,
  user_role TEXT NOT NULL,
  page TEXT NOT NULL,
  session_id TEXT,
  source_id UUID,
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);

ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS source_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS usage_events_source_occurred
  ON usage_events (source_id, occurred_at);

CREATE TABLE IF NOT EXISTS usage_events_default PARTITION OF usage_events DEFAULT;

CREATE TABLE IF NOT EXISTS usage_daily (
  day DATE NOT NULL,
  organization_id UUID NOT NULL REFERENCES clients (organization_id),
  page_views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, organization_id)
);

CREATE TABLE IF NOT EXISTS usage_daily_user (
  day DATE NOT NULL,
  organization_id UUID NOT NULL REFERENCES clients (organization_id),
  user_id UUID NOT NULL,
  user_label TEXT NOT NULL,
  user_role TEXT NOT NULL,
  page_views INTEGER NOT NULL DEFAULT 0,
  last_page TEXT NOT NULL,
  last_seen TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (day, organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS usage_daily_page (
  day DATE NOT NULL,
  organization_id UUID NOT NULL REFERENCES clients (organization_id),
  page TEXT NOT NULL,
  page_views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, organization_id, page)
);

CREATE TABLE IF NOT EXISTS usage_daily_session (
  day DATE NOT NULL,
  organization_id UUID NOT NULL REFERENCES clients (organization_id),
  session_id TEXT NOT NULL,
  PRIMARY KEY (day, organization_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_usage_daily_user_org_day
  ON usage_daily_user (organization_id, day);
CREATE INDEX IF NOT EXISTS idx_usage_daily_page_org_day
  ON usage_daily_page (organization_id, day);

CREATE TABLE IF NOT EXISTS client_reports (
  organization_id UUID NOT NULL REFERENCES clients (organization_id) ON DELETE CASCADE,
  report_id UUID NOT NULL,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  business_unit_id UUID NOT NULL,
  business_unit_name TEXT NOT NULL,
  created_at TIMESTAMPTZ,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, report_id)
);

ALTER TABLE client_reports ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS client_scope_totals (
  organization_id UUID NOT NULL REFERENCES clients (organization_id) ON DELETE CASCADE,
  report_id UUID NOT NULL,
  scope INTEGER NOT NULL,
  tco2e NUMERIC NOT NULL,
  PRIMARY KEY (organization_id, report_id, scope)
);

CREATE TABLE IF NOT EXISTS client_business_units (
  organization_id UUID NOT NULL REFERENCES clients (organization_id) ON DELETE CASCADE,
  unit_id UUID NOT NULL,
  name TEXT NOT NULL,
  code TEXT,
  parent_unit_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (organization_id, unit_id)
);

CREATE TABLE IF NOT EXISTS client_structure_counts (
  organization_id UUID PRIMARY KEY REFERENCES clients (organization_id) ON DELETE CASCADE,
  report_count INTEGER NOT NULL,
  emission_count INTEGER NOT NULL,
  emission_with_data_count INTEGER NOT NULL,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
