-- H2 Live Sensors — Supabase / Postgres schema
-- Run in Supabase → SQL Editor → New query → paste → Run
-- Or leave DB_AUTO_MIGRATE=true (default) and the server creates these on boot.

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS readings (
  id BIGSERIAL PRIMARY KEY,
  topic TEXT,
  device TEXT,
  payload_json TEXT NOT NULL,
  inlet_temp DOUBLE PRECISION,
  outlet_temp DOUBLE PRECISION,
  outlet_rh DOUBLE PRECISION,
  curing_time DOUBLE PRECISION,
  compressor_rpm DOUBLE PRECISION,
  compressor_status TEXT,
  damper_position DOUBLE PRECISION,
  machine_status TEXT,
  total_run_time DOUBLE PRECISION,
  mode TEXT,
  total_kwh DOUBLE PRECISION,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  received_ms BIGINT
);

CREATE INDEX IF NOT EXISTS readings_id_desc_idx ON readings (id DESC);
CREATE INDEX IF NOT EXISTS readings_received_at_idx ON readings (received_at DESC);

-- Optional: allow service role full access (server uses connection string, not anon key)
-- RLS is off by default for these tables when using the direct Postgres URL from the server.
