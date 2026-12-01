/**
 * Canonical valid H2 sensor payload (matches dashboard FIELDS + db.insertReading).
 */

const FIELD_KEYS = [
  "device",
  "inletTemp",
  "outletTemp",
  "outletRh",
  "curingTime",
  "compressorRpm",
  "compressorStatus",
  "damperPosition",
  "machineStatus",
  "totalRunTime",
  "mode",
  "totalKwh",
];

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function round(n, digits = 1) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function jitter(base, spread, digits = 1) {
  return round(base + (Math.random() * 2 - 1) * spread, digits);
}

/**
 * Build one valid JSON object the server/dashboard accept.
 * @param {object} [overrides]
 * @param {object} [prev] previous payload for smooth replay drift
 */
function buildValidPayload(overrides = {}, prev = null) {
  const p = prev && typeof prev === "object" ? prev : {};

  const inletTemp = clamp(
    Number.isFinite(Number(overrides.inletTemp))
      ? Number(overrides.inletTemp)
      : jitter(Number.isFinite(Number(p.inletTemp)) ? Number(p.inletTemp) : 45.2, 0.8),
    0,
    120
  );
  const outletTemp = clamp(
    Number.isFinite(Number(overrides.outletTemp))
      ? Number(overrides.outletTemp)
      : jitter(Number.isFinite(Number(p.outletTemp)) ? Number(p.outletTemp) : 62.8, 1.0),
    0,
    150
  );
  const outletRh = clamp(
    Number.isFinite(Number(overrides.outletRh))
      ? Number(overrides.outletRh)
      : jitter(Number.isFinite(Number(p.outletRh)) ? Number(p.outletRh) : 18.5, 1.5),
    0,
    100
  );
  const curingTime = Math.max(
    0,
    Math.round(
      Number.isFinite(Number(overrides.curingTime))
        ? Number(overrides.curingTime)
        : (Number.isFinite(Number(p.curingTime)) ? Number(p.curingTime) : 120) + 1
    )
  );
  const compressorRpm = Math.max(
    0,
    Math.round(
      Number.isFinite(Number(overrides.compressorRpm))
        ? Number(overrides.compressorRpm)
        : jitter(Number.isFinite(Number(p.compressorRpm)) ? Number(p.compressorRpm) : 2850, 40, 0)
    )
  );
  const damperPosition = clamp(
    Number.isFinite(Number(overrides.damperPosition))
      ? Number(overrides.damperPosition)
      : jitter(Number.isFinite(Number(p.damperPosition)) ? Number(p.damperPosition) : 42, 3, 0),
    0,
    100
  );
  const totalRunTime = round(
    Number.isFinite(Number(overrides.totalRunTime))
      ? Number(overrides.totalRunTime)
      : (Number.isFinite(Number(p.totalRunTime)) ? Number(p.totalRunTime) : 1532.5) + 0.05,
    2
  );
  const totalKwh = round(
    Number.isFinite(Number(overrides.totalKwh))
      ? Number(overrides.totalKwh)
      : (Number.isFinite(Number(p.totalKwh)) ? Number(p.totalKwh) : 8420.3) + 0.02,
    2
  );

  const compressorStatus =
    overrides.compressorStatus != null
      ? String(overrides.compressorStatus)
      : p.compressorStatus
        ? String(p.compressorStatus)
        : "running";
  const machineStatus =
    overrides.machineStatus != null
      ? String(overrides.machineStatus)
      : p.machineStatus
        ? String(p.machineStatus)
        : "ok";
  const mode =
    overrides.mode != null ? String(overrides.mode) : p.mode ? String(p.mode) : "auto";
  const device =
    overrides.device != null ? String(overrides.device) : p.device ? String(p.device) : "H2-01";

  return {
    device,
    inletTemp,
    outletTemp,
    outletRh,
    curingTime,
    compressorRpm,
    compressorStatus,
    damperPosition,
    machineStatus,
    totalRunTime,
    mode,
    totalKwh,
    ts: new Date().toISOString(),
  };
}

/**
 * Normalize unknown/partial input into a valid payload (fills missing fields).
 */
function normalizeToValid(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return buildValidPayload();
  }
  return buildValidPayload(input, null);
}

/**
 * Lightweight shape check — true if object has the core numeric fields.
 */
function isValidPayload(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const needNums = ["inletTemp", "outletTemp", "outletRh", "compressorRpm", "damperPosition"];
  for (const key of needNums) {
    if (!Number.isFinite(Number(obj[key]))) return false;
  }
  if (obj.device != null && String(obj.device).trim() === "") return false;
  return true;
}

function payloadToJson(payload) {
  return JSON.stringify(payload, null, 2);
}

module.exports = {
  FIELD_KEYS,
  buildValidPayload,
  normalizeToValid,
  isValidPayload,
  payloadToJson,
};
