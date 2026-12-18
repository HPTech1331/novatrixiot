/**
 * Database facade.
 *
 * - Default: free local JSON file (`data/h2-db.json`)
 * - Optional: Supabase / any Postgres when DATABASE_URL or SUPABASE_DB_URL is set
 * - If Postgres is unreachable (common on Render free + Supabase IPv6-only direct host),
 *   falls back to the file DB unless DB_REQUIRED=true.
 *
 * All methods are async.
 */
const fileStore = require("./dbFile");
const postgresStore = require("./dbPostgres");

function wantsPostgres() {
  return Boolean(postgresStore.resolveDatabaseUrl());
}

/** Active store — may switch from postgres → file on init failure. */
let backend = wantsPostgres() ? postgresStore : fileStore;
let readyPromise = null;
let info = backend.getInfo();
let fallbackReason = null;

function bind(method) {
  return (...args) => backend[method](...args);
}

async function init() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const preferPostgres = wantsPostgres();
      if (!preferPostgres) {
        backend = fileStore;
        info = await fileStore.init();
        fallbackReason = null;
        return info;
      }

      try {
        backend = postgresStore;
        info = await postgresStore.init();
        fallbackReason = null;
        return info;
      } catch (err) {
        const required =
          process.env.DB_REQUIRED === "true" || process.env.DB_REQUIRED === "1";
        if (required) {
          readyPromise = null;
          throw err;
        }

        const msg = String(err && err.message ? err.message : err);
        console.error("[db] postgres failed:", msg);
        console.warn(
          "[db] falling back to file DB so the site can stay online. " +
            "On Render + Supabase, set DATABASE_URL to the Session pooler (IPv4) URI — see SUPABASE.md. " +
            "Set DB_REQUIRED=true to fail hard instead of falling back."
        );
        try {
          await postgresStore.shutdown?.();
        } catch {
          /* ignore */
        }
        backend = fileStore;
        info = await fileStore.init();
        fallbackReason = msg;
        info = {
          ...info,
          wantedDriver: "postgres",
          fallbackFrom: "postgres",
          fallbackReason: msg,
        };
        return info;
      }
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

function getInfo() {
  const base = info || backend.getInfo();
  if (fallbackReason && base && !base.fallbackReason) {
    return {
      ...base,
      wantedDriver: "postgres",
      fallbackFrom: "postgres",
      fallbackReason,
    };
  }
  return base;
}

module.exports = {
  // Compatibility: file path (null on Postgres)
  get dbPath() {
    return backend.dbPath;
  },
  init,
  getInfo,
  ensureAdmin: bind("ensureAdmin"),
  forceSetAdminPassword: bind("forceSetAdminPassword"),
  findUserByUsername: bind("findUserByUsername"),
  findUserById: bind("findUserById"),
  createUser: bind("createUser"),
  verifyPassword: bind("verifyPassword"),
  insertReading: bind("insertReading"),
  listReadings: bind("listReadings"),
  getLatestReading: bind("getLatestReading"),
  countReadings: bind("countReadings"),
  clearReadings: bind("clearReadings"),
};
