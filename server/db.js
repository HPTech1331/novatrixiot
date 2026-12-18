/**
 * Database facade.
 *
 * - Default: free local JSON file (`data/h2-db.json`)
 * - Optional: Supabase / any Postgres when DATABASE_URL or SUPABASE_DB_URL is set
 *
 * All methods are async.
 */
const fileStore = require("./dbFile");
const postgresStore = require("./dbPostgres");

function wantsPostgres() {
  return Boolean(postgresStore.resolveDatabaseUrl());
}

const backend = wantsPostgres() ? postgresStore : fileStore;

let readyPromise = null;
let info = backend.getInfo();

async function init() {
  if (!readyPromise) {
    readyPromise = (async () => {
      info = await backend.init();
      return info;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

function getInfo() {
  return info || backend.getInfo();
}

module.exports = {
  // Compatibility: file path (null on Postgres)
  get dbPath() {
    return backend.dbPath;
  },
  init,
  getInfo,
  ensureAdmin: (...args) => backend.ensureAdmin(...args),
  forceSetAdminPassword: (...args) => backend.forceSetAdminPassword(...args),
  findUserByUsername: (...args) => backend.findUserByUsername(...args),
  findUserById: (...args) => backend.findUserById(...args),
  createUser: (...args) => backend.createUser(...args),
  verifyPassword: (...args) => backend.verifyPassword(...args),
  insertReading: (...args) => backend.insertReading(...args),
  listReadings: (...args) => backend.listReadings(...args),
  getLatestReading: (...args) => backend.getLatestReading(...args),
  countReadings: (...args) => backend.countReadings(...args),
  clearReadings: (...args) => backend.clearReadings(...args),
};
