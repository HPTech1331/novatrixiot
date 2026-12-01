const mqtt = require("mqtt");
const db = require("./db");

function startMqttIngest({ url, username, password, topic, qos = 1, onReading }) {
  if (!url) {
    console.warn("[mqtt] MQTT_URL missing — ingest disabled");
    return { stop() {}, getStatus: () => ({ state: "disabled" }) };
  }

  let state = "connecting";
  let lastError = null;
  let client = null;

  const clientId = `h2-server-${Math.random().toString(16).slice(2, 10)}`;

  try {
    client = mqtt.connect(url, {
      clientId,
      username: username || undefined,
      password: password || undefined,
      keepalive: 60,
      clean: true,
      reconnectPeriod: 4000,
      connectTimeout: 20_000,
      protocolVersion: 4,
    });
  } catch (err) {
    state = "error";
    lastError = err.message;
    console.error("[mqtt] failed to start:", err.message);
    return {
      stop() {},
      getStatus: () => ({ state, lastError, topic }),
    };
  }

  client.on("connect", () => {
    state = "connected";
    lastError = null;
    console.log("[mqtt] connected");
    client.subscribe(topic, { qos: Number(qos) || 1 }, (err) => {
      if (err) {
        state = "error";
        lastError = err.message;
        console.error("[mqtt] subscribe failed:", err.message);
        return;
      }
      console.log(`[mqtt] subscribed → ${topic}`);
    });
  });

  client.on("reconnect", () => {
    state = "reconnecting";
  });

  client.on("offline", () => {
    state = "offline";
  });

  client.on("close", () => {
    if (state !== "stopped") state = "closed";
  });

  client.on("error", (err) => {
    state = "error";
    lastError = err.message;
    console.error("[mqtt] error:", err.message);
  });

  client.on("message", (msgTopic, payloadBuf) => {
    const payloadText = payloadBuf.toString();
    let parsed = null;
    try {
      parsed = JSON.parse(payloadText);
    } catch {
      parsed = null;
    }

    try {
      const reading = db.insertReading(msgTopic, payloadText, parsed);
      if (typeof onReading === "function") onReading(reading);
    } catch (err) {
      console.error("[mqtt] failed to save reading:", err.message);
    }
  });

  return {
    stop() {
      state = "stopped";
      try {
        client.end(true);
      } catch {
        /* ignore */
      }
    },
    getStatus() {
      return {
        state,
        lastError,
        topic,
        connected: state === "connected",
      };
    },
  };
}

module.exports = { startMqttIngest };
