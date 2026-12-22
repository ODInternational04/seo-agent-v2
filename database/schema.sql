-- Run once using the Supabase SQL editor or an administrative Postgres connection.
-- This private schema is used only by the Next.js server, not the Supabase Data API.
CREATE SCHEMA IF NOT EXISTS seo_agent;

CREATE TABLE IF NOT EXISTS seo_agent.users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'reviewer',
  created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS seo_agent.sites (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  site_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS seo_agent.site_profiles (
  site_id INTEGER PRIMARY KEY REFERENCES seo_agent.sites(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL,
  updated_by INTEGER REFERENCES seo_agent.users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS seo_agent.connections (
  id SERIAL PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES seo_agent.sites(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  account_email TEXT,
  property_id TEXT,
  property_name TEXT,
  encrypted_tokens TEXT,
  last_error TEXT,
  last_checked_at TIMESTAMPTZ,
  last_check_summary TEXT,
  connected_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS connections_site_provider ON seo_agent.connections(site_id, provider);
