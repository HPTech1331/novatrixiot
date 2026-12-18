const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { mapReading, buildReadingRow, MAX_READINGS } = require("./dbShared");

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, "..", "data");
const dbPath = path.join(dataDir, "h2-db.json");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function defaultData() {
  return {
    users: [],
    readings: [],
    nextUserId: 1,
    nextReadingId: 1,
  };
}

function load() {
  try {
    if (!fs.existsSync(dbPath)) return defaultData();
    const raw = fs.readFileSync(dbPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      ...defaultData(),
      ...parsed,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      readings: Array.isArray(parsed.readings) ? parsed.readings : [],
    };
  } catch {
    return defaultData();
  }
}

let store = load();

function save() {
  const tmp = `${dbPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, dbPath);
}

async function init() {
  store = load();
  return getInfo();
}

function getInfo() {
  return {
    driver: "file",
    ready: true,
    path: dbPath,
    label: path.basename(dbPath),
  };
}

async function ensureAdmin(username, password) {
  const name = String(username || "admin").trim() || "admin";
  const pass = String(password || "");
  const existing = store.users.find((u) => u.username.toLowerCase() === name.toLowerCase());

  if (existing) {
    if (pass && existing.passwordHash && !bcrypt.compareSync(pass, existing.passwordHash)) {
      existing.passwordHash = bcrypt.hashSync(pass, 12);
      existing.role = "admin";
      save();
      return { created: false, updated: true, username: existing.username };
    }
    if (existing.role !== "admin") {
      existing.role = "admin";
      save();
    }
    return { created: false, updated: false, username: existing.username };
  }

  if (!pass) {
    throw new Error("ADMIN_PASSWORD is required to create the first admin user");
  }

  const passwordHash = bcrypt.hashSync(pass, 12);
  store.users.push({
    id: store.nextUserId++,
    username: name,
    passwordHash,
    role: "admin",
    createdAt: new Date().toISOString(),
  });
  save();
  return { created: true, updated: false, username: name };
}

async function forceSetAdminPassword(username, password) {
  const name = String(username || "admin").trim() || "admin";
  const pass = String(password || "");
  if (!pass) throw new Error("password required");

  const passwordHash = bcrypt.hashSync(pass, 12);
  const existing = store.users.find((u) => u.username.toLowerCase() === name.toLowerCase());
  if (existing) {
    existing.username = name;
    existing.passwordHash = passwordHash;
    existing.role = "admin";
    save();
    return { created: false, updated: true, username: name };
  }

  store.users.push({
    id: store.nextUserId++,
    username: name,
    passwordHash,
    role: "admin",
    createdAt: new Date().toISOString(),
  });
  save();
  return { created: true, updated: false, username: name };
}

async function findUserByUsername(username) {
  return (
    store.users.find((u) => u.username.toLowerCase() === String(username).toLowerCase()) || null
  );
}

async function findUserById(id) {
  const user = store.users.find((u) => u.id === Number(id));
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function createUser(username, password, role = "user") {
  if (await findUserByUsername(username)) {
    throw new Error("Username already exists");
  }
  const passwordHash = bcrypt.hashSync(password, 12);
  const user = {
    id: store.nextUserId++,
    username,
    passwordHash,
    role,
    createdAt: new Date().toISOString(),
  };
  store.users.push(user);
  save();
  return findUserById(user.id);
}

async function verifyPassword(userRow, password) {
  const full = store.users.find((u) => u.id === userRow.id) || userRow;
  if (!full?.passwordHash) return false;
  return bcrypt.compareSync(password, full.passwordHash);
}

async function insertReading(topic, payloadText, parsed) {
  const row = buildReadingRow(topic, payloadText, parsed);
  const reading = {
    id: store.nextReadingId++,
    ...row,
  };

  store.readings.push(reading);
  if (store.readings.length > MAX_READINGS) {
    store.readings = store.readings.slice(store.readings.length - MAX_READINGS);
  }
  save();
  return mapReading(reading);
}

async function listReadings({ limit = 50, beforeId = null } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 5000);
  let rows = [...store.readings].sort((a, b) => b.id - a.id);
  if (beforeId) rows = rows.filter((r) => r.id < Number(beforeId));
  return rows.slice(0, safeLimit).map(mapReading);
}

async function getLatestReading() {
  if (!store.readings.length) return null;
  const row = store.readings.reduce((best, cur) => (cur.id > best.id ? cur : best));
  return mapReading(row);
}

async function countReadings() {
  return store.readings.length;
}

async function clearReadings() {
  store.readings = [];
  save();
}

module.exports = {
  dbPath,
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
