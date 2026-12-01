/**
 * Send valid H2 sensor data (replay / demo).
 *
 * Modes:
 *   1) API (default) — POST /api/readings/replay on local server
 *      Needs: npm start running, admin login
 *   2) MQTT — publish valid JSON to the broker
 *      Needs: MQTT_* in .env
 *
 * Usage:
 *   npm run replay
 *   npm run replay -- --count 5
 *   npm run replay -- --mqtt
 *   npm run replay -- --loop --interval 3000
 */
const path = require("path");
const dotenv = require("dotenv");
const mqtt = require("mqtt");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const {
  buildValidPayload,
  normalizeToValid,
  isValidPayload,
  payloadToJson,
} = require("../server/samplePayload");

const args = process.argv.slice(2);
function flag(name) {
  return args.includes(`--${name}`);
}
function opt(name, fallback) {
  const i = args.indexOf(`--${name}`);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith("--")) return args[i + 1];
  return fallback;
}

const COUNT = Math.min(Math.max(Number(opt("count", "1")) || 1, 1), 50);
const INTERVAL = Math.min(Math.max(Number(opt("interval", "3000")) || 3000, 500), 60_000);
const LOOP = flag("loop");
const USE_MQTT = flag("mqtt");
const PORT = Number(process.env.PORT) || 3000;
const BASE = process.env.REPLAY_URL || `http://127.0.0.1:${PORT}`;
const USER = process.env.ADMIN_USERNAME || "admin";
const PASS = process.env.ADMIN_PASSWORD || "ChangeMe123!";
const TOPIC = process.env.MQTT_TOPIC || "sensors/h2/demo";

async function login() {
  const res = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: USER, password: PASS }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Login failed (${res.status})`);
  return data.token;
}

async function replayViaApi(token, count) {
  const res = await fetch(`${BASE}/api/readings/replay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ count }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Replay failed (${res.status})`);
  return data;
}

function publishMqttOnce(client, payload) {
  return new Promise((resolve, reject) => {
    const text = payloadToJson(payload);
    if (!isValidPayload(payload)) {
      reject(new Error("Generated payload failed validation"));
      return;
    }
    client.publish(TOPIC, text, { qos: Number(process.env.MQTT_QOS) || 1 }, (err) => {
      if (err) reject(err);
      else resolve(payload);
    });
  });
}

async function runMqtt() {
  const url = process.env.MQTT_URL;
  if (!url) {
    throw new Error("MQTT_URL missing in .env — use API mode (default) or set MQTT_*");
  }

  const client = mqtt.connect(url, {
    clientId: `h2-replay-${Math.random().toString(16).slice(2, 8)}`,
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
    keepalive: 60,
    clean: true,
    reconnectPeriod: 0,
    connectTimeout: 20_000,
    protocolVersion: 4,
  });

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("MQTT connect timeout")), 20_000);
    client.once("connect", () => {
      clearTimeout(t);
      resolve();
    });
    client.once("error", (err) => {
      clearTimeout(t);
      reject(err);
    });
  });

  console.log(`[replay] MQTT connected → ${TOPIC}`);

  let prev = null;
  const send = async () => {
    const payload = buildValidPayload({}, prev);
    await publishMqttOnce(client, payload);
    prev = payload;
    console.log(`[replay] published valid`, {
      device: payload.device,
      inletTemp: payload.inletTemp,
      outletTemp: payload.outletTemp,
      outletRh: payload.outletRh,
    });
  };

  if (LOOP) {
    console.log(`[replay] loop every ${INTERVAL}ms (Ctrl+C to stop)`);
    await send();
    const timer = setInterval(() => {
      send().catch((err) => console.error("[replay]", err.message || err));
    }, INTERVAL);
    const stop = () => {
      clearInterval(timer);
      try {
        client.end(true);
      } catch {
        /* ignore */
      }
      process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    return;
  }

  for (let i = 0; i < COUNT; i += 1) {
    await send();
  }
  client.end(true);
  console.log(`[replay] done — ${COUNT} valid message(s)`);
}

async function runApi() {
  console.log(`[replay] API mode → ${BASE}`);
  const token = await login();

  const once = async () => {
    const data = await replayViaApi(token, LOOP ? 1 : COUNT);
    const last = data.reading;
    console.log(`[replay] ok valid=${data.valid} count=${data.count}`, {
      id: last?.id,
      device: last?.device || last?.fields?.device,
      inletTemp: last?.fields?.inletTemp,
      outletTemp: last?.fields?.outletTemp,
      outletRh: last?.fields?.outletRh,
    });
  };

  if (LOOP) {
    console.log(`[replay] loop every ${INTERVAL}ms (Ctrl+C to stop)`);
    await once();
    const timer = setInterval(() => {
      once().catch((err) => console.error("[replay]", err.message || err));
    }, INTERVAL);
    const stop = () => {
      clearInterval(timer);
      process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    return;
  }

  await once();
  console.log("[replay] done");
}

async function main() {
  // sanity: sample must validate
  const sample = normalizeToValid({});
  if (!isValidPayload(sample)) {
    throw new Error("Internal: sample payload invalid");
  }

  if (USE_MQTT) await runMqtt();
  else await runApi();
}

main().catch((err) => {
  console.error("[replay] FAIL:", err.message || err);
  if (!USE_MQTT) {
    console.error("Start the app first: npm start");
    console.error("Or use MQTT: npm run replay -- --mqtt");
  }
  process.exit(1);
});
