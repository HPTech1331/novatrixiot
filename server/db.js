const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

// DATA_DIR lets cloud hosts mount a persistent volume (Render/Railway/Docker)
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

function pick(obj, keys) {
  if (!obj || typeof obj !== "object") return undefined;
  const lower = {};
  for (const [k, v] of Object.entries(obj)) lower[String(k).toLowerCase()] = v;
  for (const key of keys) {
    if (
      Object.prototype.hasOwnProperty.call(obj, key) &&
      obj[key] !== undefined &&
      obj[key] !== null &&
      obj[key] !== ""
    ) {
      return obj[key];
    }
    const v = lower[String(key).toLowerCase()];
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}

function toNum(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStr(v) {
  if (v === undefined || v === null || v === "") return null;
  return String(v);
}

/**
 * Some clients accidentally publish a full DB reading row (with nested payload_json).
 * Unwrap to a flat sensor object and rebuild a clean JSON string.
 */
function normalizeIncomingPayload(payloadText, parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { data: {}, payloadText: typeof payloadText === "string" ? payloadText : "" };
  }

  let data = { ...parsed };
  let depth = 0;

  while (
    depth < 5 &&
    data &&
    typeof data === "object" &&
    (Object.prototype.hasOwnProperty.call(data, "payload_json") ||
      Object.prototype.hasOwnProperty.call(data, "inlet_temp") ||
      Object.prototype.hasOwnProperty.call(data, "received_ms"))
  ) {
    depth += 1;
    let inner = null;
    if (typeof data.payload_json === "string") {
      try {
        inner = JSON.parse(data.payload_json);
      } catch {
        inner = null;
      }
    } else if (data.payload_json && typeof data.payload_json === "object") {
      inner = data.payload_json;
    }

    // Prefer nested sensor JSON when present; otherwise map snake_case row fields.
    if (inner && typeof inner === "object" && !Array.isArray(inner)) {
      const looksLikeRow =
        Object.prototype.hasOwnProperty.call(inner, "payload_json") ||
        Object.prototype.hasOwnProperty.call(inner, "inlet_temp") ||
        Object.prototype.hasOwnProperty.call(inner, "received_ms");
      if (looksLikeRow) {
        data = inner;
        continue;
      }
      data = {
        device: data.device ?? inner.device,
        ...inner,
        inletTemp: inner.inletTemp ?? data.inlet_temp ?? data.inletTemp,
        outletTemp: inner.outletTemp ?? data.outlet_temp ?? data.outletTemp,
        outletRh: inner.outletRh ?? data.outlet_rh ?? data.outletRh,
        curingTime: inner.curingTime ?? data.curing_time ?? data.curingTime,
        compressorRpm: inner.compressorRpm ?? data.compressor_rpm ?? data.compressorRpm,
        compressorStatus:
          inner.compressorStatus ?? data.compressor_status ?? data.compressorStatus,
        damperPosition: inner.damperPosition ?? data.damper_position ?? data.damperPosition,
        machineStatus: inner.machineStatus ?? data.machine_status ?? data.machineStatus,
        totalRunTime: inner.totalRunTime ?? data.total_run_time ?? data.totalRunTime,
        mode: inner.mode ?? data.mode,
        totalKwh: inner.totalKwh ?? data.total_kwh ?? data.totalKwh,
      };
      break;
    }

    data = {
      device: data.device,
      inletTemp: data.inlet_temp ?? data.inletTemp,
      outletTemp: data.outlet_temp ?? data.outletTemp,
      outletRh: data.outlet_rh ?? data.outletRh,
      curingTime: data.curing_time ?? data.curingTime,
      compressorRpm: data.compressor_rpm ?? data.compressorRpm,
      compressorStatus: data.compressor_status ?? data.compressorStatus,
      damperPosition: data.damper_position ?? data.damperPosition,
      machineStatus: data.machine_status ?? data.machineStatus,
      totalRunTime: data.total_run_time ?? data.totalRunTime,
      mode: data.mode,
      totalKwh: data.total_kwh ?? data.totalKwh,
    };
    break;
  }

  // Drop DB bookkeeping keys if they leaked into the sensor object
  const clean = { ...data };
  delete clean.id;
  delete clean.topic;
  delete clean.payload_json;
  delete clean.received_at;
  delete clean.received_ms;
  delete clean.inlet_temp;
  delete clean.outlet_temp;
  delete clean.outlet_rh;
  delete clean.curing_time;
  delete clean.compressor_rpm;
  delete clean.compressor_status;
  delete clean.damper_position;
  delete clean.machine_status;
  delete clean.total_run_time;
  delete clean.total_kwh;

  const text = JSON.stringify(clean, null, 2);
  return { data: clean, payloadText: text };
}

/**
 * Bootstrap admin from env.
 * - Creates admin if missing
 * - If admin exists but ADMIN_PASSWORD no longer matches the stored hash,
 *   re-hash so Render/local env password always works after restart
 */
function ensureAdmin(username, password) {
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
    // Keep role admin for the bootstrap account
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

/**
 * Always set bootstrap admin password (local recovery / scripts).
 */
function forceSetAdminPassword(username, password) {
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

function findUserByUsername(username) {
  return store.users.find((u) => u.username.toLowerCase() === String(username).toLowerCase()) || null;
}

function findUserById(id) {
  const user = store.users.find((u) => u.id === Number(id));
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function createUser(username, password, role = "user") {
  if (findUserByUsername(username)) {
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

function verifyPassword(userRow, password) {
  const full = store.users.find((u) => u.id === userRow.id) || userRow;
  if (!full?.passwordHash) return false;
  return bcrypt.compareSync(password, full.passwordHash);
}

function insertReading(topic, payloadText, parsed) {
  const normalized = normalizeIncomingPayload(payloadText, parsed);
  const data = normalized.data;
  const cleanPayloadText = normalized.payloadText;
  const receivedMs = Date.now();
  const receivedAt = new Date(receivedMs).toISOString();

  const reading = {
    id: store.nextReadingId++,
    topic,
    device: toStr(pick(data, ["device", "deviceId", "device_id", "Device", "DeviceId"])),
    payload_json: cleanPayloadText,
    inlet_temp: toNum(pick(data, ["inletTemp", "inlet_temp", "inletTemperature"])),
    outlet_temp: toNum(pick(data, ["outletTemp", "outlet_temp", "outletTemperature"])),
    outlet_rh: toNum(pick(data, ["outletRh", "outlet_rh", "rh", "RH"])),
    curing_time: toNum(pick(data, ["curingTime", "curing_time", "cureTime"])),
    compressor_rpm: toNum(pick(data, ["compressorRpm", "compressor_rpm", "rpm"])),
    compressor_status: toStr(pick(data, ["compressorStatus", "compressor_status"])),
    damper_position: toNum(
      pick(data, ["damperPosition", "damper_position", "damperPossition", "damper"])
    ),
    machine_status: toStr(pick(data, ["machineStatus", "machine_status", "status", "state"])),
    total_run_time: toNum(pick(data, ["totalRunTime", "total_run_time", "runTime"])),
    mode: toStr(pick(data, ["mode", "operatingMode"])),
    total_kwh: toNum(pick(data, ["totalKwh", "total_kwh", "kwh", "energy"])),
    received_at: receivedAt,
    received_ms: receivedMs,
  };

  store.readings.push(reading);

  // Keep file size reasonable for a free local store
  const MAX = 5000;
  if (store.readings.length > MAX) {
    store.readings = store.readings.slice(store.readings.length - MAX);
  }

  save();
  return mapReading(reading);
}

function mapReading(row) {
  if (!row) return null;
  let payload = {};
  try {
    payload = JSON.parse(row.payload_json);
  } catch {
    payload = { raw: row.payload_json };
  }
  return {
    id: row.id,
    topic: row.topic,
    device: row.device,
    payload,
    receivedAt: row.received_at,
    receivedMs: row.received_ms,
    fields: {
      inletTemp: row.inlet_temp,
      outletTemp: row.outlet_temp,
      outletRh: row.outlet_rh,
      curingTime: row.curing_time,
      compressorRpm: row.compressor_rpm,
      compressorStatus: row.compressor_status,
      damperPosition: row.damper_position,
      machineStatus: row.machine_status,
      totalRunTime: row.total_run_time,
      mode: row.mode,
      totalKwh: row.total_kwh,
    },
  };
}

function listReadings({ limit = 50, beforeId = null } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 500);
  let rows = [...store.readings].sort((a, b) => b.id - a.id);
  if (beforeId) rows = rows.filter((r) => r.id < Number(beforeId));
  return rows.slice(0, safeLimit).map(mapReading);
}

function getLatestReading() {
  if (!store.readings.length) return null;
  const row = store.readings.reduce((best, cur) => (cur.id > best.id ? cur : best));
  return mapReading(row);
}

function countReadings() {
  return store.readings.length;
}

function clearReadings() {
  store.readings = [];
  save();
}

module.exports = {
  dbPath,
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
