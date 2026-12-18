const dns = require("dns");
const bcrypt = require("bcryptjs");
const { mapReading, buildReadingRow, MAX_READINGS } = require("./dbShared");

// Prefer IPv4 when DNS returns both A + AAAA (Render free often cannot open IPv6).
try {
  if (typeof dns.setDefaultResultOrder === "function") {
    dns.setDefaultResultOrder("ipv4first");
  }
} catch {
  /* older Node */
}

let pool = null;
let connectionLabel = "postgres";

const SCHEMA_SQL = `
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
`;

function resolveDatabaseUrl() {
  const raw =
    process.env.DATABASE_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.POSTGRES_URL ||
    "";
  return String(raw).trim() || null;
}

function maskDbUrl(url) {
  try {
    const u = new URL(url);
    if (u.password) u.password = "***";
    return `${u.hostname}:${u.port || "5432"}${u.pathname || ""}`;
  } catch {
    return "postgres";
  }
}

function getInfo() {
  return {
    driver: "postgres",
    ready: Boolean(pool),
    path: null,
    label: connectionLabel,
  };
}

async function init() {
  const databaseUrl = resolveDatabaseUrl();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL / SUPABASE_DB_URL is required for Postgres mode");
  }

  // Lazy require so file-only installs without pg still work until Postgres is chosen
  let pg;
  try {
    pg = require("pg");
  } catch {
    throw new Error(
      'Postgres mode needs the "pg" package. Run: npm install pg'
    );
  }

  connectionLabel = maskDbUrl(databaseUrl);

  const useSsl =
    process.env.DB_SSL === "false"
      ? false
      : process.env.DB_SSL === "true" ||
        /supabase\.co|pooler\.supabase\.com|amazonaws\.com|neon\.tech|render\.com/i.test(
          databaseUrl
        ) ||
        databaseUrl.includes("sslmode=require");

  // Direct host is often IPv6-only on free Supabase; pooler is IPv4-friendly (needed on Render).
  let parsedHost = "";
  try {
    parsedHost = new URL(databaseUrl).hostname || "";
  } catch {
    parsedHost = "";
  }
  const looksLikeDirectSupabase = /^db\.[a-z0-9]+\.supabase\.co$/i.test(parsedHost);
  const looksLikePooler =
    /pooler\.supabase\.com$/i.test(parsedHost) ||
    /:6543\b/.test(databaseUrl) ||
    /[?&]pgbouncer=true/i.test(databaseUrl);

  pool = new pg.Pool({
    connectionString: databaseUrl,
    max: Number(process.env.DB_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 15_000),
    ssl: useSsl
      ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === "true" }
      : undefined,
  });

  // Verify connection
  try {
    const client = await pool.connect();
    try {
      await client.query("SELECT 1");
      const autoMigrate = process.env.DB_AUTO_MIGRATE !== "false";
      if (autoMigrate) {
        await client.query(SCHEMA_SQL);
      }
    } finally {
      client.release();
    }
  } catch (err) {
    const raw = String(err && err.message ? err.message : err);
    try {
      await pool.end();
    } catch {
      /* ignore */
    }
    pool = null;

    const ipv6Hint =
      /ENETUNREACH|ENOTFOUND|EHOSTUNREACH|ETIMEDOUT|ECONNREFUSED/i.test(raw) ||
      /:[0-9a-f]{0,4}:[0-9a-f:]+/i.test(raw);

    if (ipv6Hint || looksLikeDirectSupabase) {
      const tip = looksLikePooler
        ? "Pooler URI is set but still unreachable — check password, region, and that the Supabase project is not paused."
        : "Supabase direct host (db.*.supabase.co) is often IPv6-only. Render free cannot reach IPv6. " +
          "In Supabase → Project Settings → Database → Connection string, copy **Session pooler** URI " +
          "(host like aws-0-….pooler.supabase.com, user postgres.<project-ref>, port 5432 or 6543) " +
          "and set that as DATABASE_URL on Render. See SUPABASE.md.";
      throw new Error(`${raw} — ${tip}`);
    }
    throw err;
  }

  if (looksLikeDirectSupabase && !looksLikePooler) {
    console.warn(
      "[db] Using Supabase direct host. If deploy fails with ENETUNREACH on Render, switch DATABASE_URL to the Session pooler URI (SUPABASE.md)."
    );
  }

  return getInfo();
}

async function shutdown() {
  if (!pool) return;
  const p = pool;
  pool = null;
  try {
    await p.end();
  } catch {
    /* ignore */
  }
}

async function query(text, params = []) {
  if (!pool) throw new Error("Postgres pool not initialized");
  return pool.query(text, params);
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    role: row.role,
    createdAt: row.created_at,
  };
}

function fullUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function ensureAdmin(username, password) {
  const name = String(username || "admin").trim() || "admin";
  const pass = String(password || "");
  const existing = await findUserByUsername(name);

  if (existing) {
    const full = await query(`SELECT * FROM users WHERE id = $1`, [existing.id]);
    const row = full.rows[0];
    if (pass && row?.password_hash && !bcrypt.compareSync(pass, row.password_hash)) {
      const passwordHash = bcrypt.hashSync(pass, 12);
      await query(
        `UPDATE users SET password_hash = $1, role = 'admin', username = $2 WHERE id = $3`,
        [passwordHash, name, existing.id]
      );
      return { created: false, updated: true, username: name };
    }
    if (row && row.role !== "admin") {
      await query(`UPDATE users SET role = 'admin' WHERE id = $1`, [existing.id]);
    }
    return { created: false, updated: false, username: name };
  }

  if (!pass) {
    throw new Error("ADMIN_PASSWORD is required to create the first admin user");
  }

  const passwordHash = bcrypt.hashSync(pass, 12);
  await query(
    `INSERT INTO users (username, password_hash, role) VALUES ($1, $2, 'admin')`,
    [name, passwordHash]
  );
  return { created: true, updated: false, username: name };
}

async function forceSetAdminPassword(username, password) {
  const name = String(username || "admin").trim() || "admin";
  const pass = String(password || "");
  if (!pass) throw new Error("password required");

  const passwordHash = bcrypt.hashSync(pass, 12);
  const existing = await findUserByUsername(name);
  if (existing) {
    await query(
      `UPDATE users SET username = $1, password_hash = $2, role = 'admin' WHERE id = $3`,
      [name, passwordHash, existing.id]
    );
    return { created: false, updated: true, username: name };
  }

  await query(
    `INSERT INTO users (username, password_hash, role) VALUES ($1, $2, 'admin')`,
    [name, passwordHash]
  );
  return { created: true, updated: false, username: name };
}

async function findUserByUsername(username) {
  const res = await query(
    `SELECT id, username, password_hash, role, created_at
     FROM users WHERE lower(username) = lower($1) LIMIT 1`,
    [String(username || "")]
  );
  return fullUser(res.rows[0]);
}

async function findUserById(id) {
  const res = await query(
    `SELECT id, username, role, created_at FROM users WHERE id = $1 LIMIT 1`,
    [Number(id)]
  );
  return publicUser(res.rows[0]);
}

async function createUser(username, password, role = "user") {
  if (await findUserByUsername(username)) {
    throw new Error("Username already exists");
  }
  const passwordHash = bcrypt.hashSync(password, 12);
  const safeRole = role === "admin" ? "admin" : "user";
  const res = await query(
    `INSERT INTO users (username, password_hash, role)
     VALUES ($1, $2, $3)
     RETURNING id, username, role, created_at`,
    [username, passwordHash, safeRole]
  );
  return publicUser(res.rows[0]);
}

async function verifyPassword(userRow, password) {
  if (!userRow) return false;
  let hash = userRow.passwordHash;
  if (!hash) {
    const res = await query(`SELECT password_hash FROM users WHERE id = $1`, [userRow.id]);
    hash = res.rows[0]?.password_hash;
  }
  if (!hash) return false;
  return bcrypt.compareSync(password, hash);
}

async function trimReadings() {
  await query(
    `DELETE FROM readings
     WHERE id < COALESCE(
       (SELECT id FROM readings ORDER BY id DESC OFFSET $1 LIMIT 1),
       0
     )`,
    [MAX_READINGS]
  );
}

async function insertReading(topic, payloadText, parsed) {
  const row = buildReadingRow(topic, payloadText, parsed);
  const res = await query(
    `INSERT INTO readings (
      topic, device, payload_json,
      inlet_temp, outlet_temp, outlet_rh, curing_time,
      compressor_rpm, compressor_status, damper_position,
      machine_status, total_run_time, mode, total_kwh,
      received_at, received_ms
    ) VALUES (
      $1,$2,$3,
      $4,$5,$6,$7,
      $8,$9,$10,
      $11,$12,$13,$14,
      $15,$16
    )
    RETURNING *`,
    [
      row.topic,
      row.device,
      row.payload_json,
      row.inlet_temp,
      row.outlet_temp,
      row.outlet_rh,
      row.curing_time,
      row.compressor_rpm,
      row.compressor_status,
      row.damper_position,
      row.machine_status,
      row.total_run_time,
      row.mode,
      row.total_kwh,
      row.received_at,
      row.received_ms,
    ]
  );

  // Occasional trim keeps free-tier storage bounded
  if (Math.random() < 0.02) {
    trimReadings().catch((err) => console.warn("[db] trim readings:", err.message));
  }

  return mapReading(res.rows[0]);
}

async function listReadings({ limit = 50, beforeId = null } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 5000);
  let res;
  if (beforeId) {
    res = await query(
      `SELECT * FROM readings WHERE id < $1 ORDER BY id DESC LIMIT $2`,
      [Number(beforeId), safeLimit]
    );
  } else {
    res = await query(`SELECT * FROM readings ORDER BY id DESC LIMIT $1`, [safeLimit]);
  }
  return res.rows.map(mapReading);
}

async function getLatestReading() {
  const res = await query(`SELECT * FROM readings ORDER BY id DESC LIMIT 1`);
  return mapReading(res.rows[0]);
}

async function countReadings() {
  const res = await query(`SELECT COUNT(*)::int AS n FROM readings`);
  return res.rows[0]?.n || 0;
}

async function clearReadings() {
  await query(`TRUNCATE readings RESTART IDENTITY`);
}

module.exports = {
  dbPath: null,
  resolveDatabaseUrl,
  init,
  getInfo,
  ensureAdmin,
  forceSetAdminPassword,
  findUserByUsername,
  findUserById,
  createUser,
  verifyPassword,
  insertReading,
  listReadings,
  getLatestReading,
  countReadings,
  clearReadings,
};
