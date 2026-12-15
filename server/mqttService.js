const mqtt = require("mqtt");
const db = require("./db");

function trimEnv(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

/**
 * Normalize common HiveMQ / broker URL forms.
 * Accepts mqtt://, mqtts://, ws://, wss:// (with optional /mqtt path).
 */
function normalizeMqttUrl(raw) {
  const url = trimEnv(raw);
  if (!url) return null;

  // People sometimes paste the host only
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    // default secure MQTT TCP for bare host
    return `mqtts://${url.replace(/^\/+/, "")}`;
  }
  return url;
}

function buildStatus({ state, lastError, topic, url, configured }) {
  const connected = state === "connected";
  let hint = null;
  if (!configured || state === "disabled") {
    hint =
      "Set MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD (and MQTT_TOPIC) in Render → Environment, then redeploy.";
  } else if (state === "error" && lastError) {
    hint = lastError;
  } else if (state === "connecting" || state === "reconnecting") {
    hint = "Connecting to broker…";
  } else if (connected) {
    hint = topic ? `Subscribed to ${topic}` : "Connected";
  }

  // Never expose password; only show scheme+host for debugging
  let brokerHost = null;
  if (url) {
    try {
      const u = new URL(url.replace(/^mqtts:/i, "https:").replace(/^mqtt:/i, "http:"));
      brokerHost = u.host || null;
    } catch {
      brokerHost = null;
    }
  }

  return {
    state: configured ? state : "disabled",
    connected,
    configured: Boolean(configured),
    topic: topic || null,
    brokerHost,
    lastError: lastError || null,
    hint,
  };
}

function startMqttIngest({
  url,
  username,
  password,
  topic,
  qos = 1,
  onReading,
  onStatus,
}) {
  const normalizedUrl = normalizeMqttUrl(url);
  const user = trimEnv(username) || undefined;
  const pass = trimEnv(password) || undefined;
  const subTopic = trimEnv(topic) || "sensors/h2/demo";
  const qosNum = Number(qos);
  const subQos = Number.isFinite(qosNum) ? qosNum : 1;

  const emit = (payload) => {
    if (typeof onStatus === "function") {
      try {
        onStatus(payload);
      } catch {
        /* ignore */
      }
    }
  };

  if (!normalizedUrl) {
    console.warn("[mqtt] MQTT_URL missing — ingest disabled");
    console.warn(
      "[mqtt] On Render: Dashboard → your service → Environment → add MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD, MQTT_TOPIC"
    );
    const status = buildStatus({
      state: "disabled",
      lastError: null,
      topic: subTopic,
      url: null,
      configured: false,
    });
    return {
      stop() {},
      getStatus: () => status,
    };
  }

  let state = "connecting";
  let lastError = null;
  let client = null;

  const getStatus = () =>
    buildStatus({
      state,
      lastError,
      topic: subTopic,
      url: normalizedUrl,
      configured: true,
    });

  const setState = (next, errMsg = null) => {
    state = next;
    if (errMsg !== null) lastError = errMsg;
    emit(getStatus());
  };

  const clientId = `h2-server-${Math.random().toString(16).slice(2, 10)}`;

  console.log(`[mqtt] connecting → ${normalizedUrl.replace(/:[^:@/]+@/, ":***@")} as ${user || "(no user)"}`);
  console.log(`[mqtt] topic → ${subTopic} (qos ${subQos})`);

  try {
    const options = {
      clientId,
      username: user,
      password: pass,
      keepalive: 60,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30_000,
      protocolVersion: 4,
      // HiveMQ Cloud / TLS brokers
      rejectUnauthorized: true,
    };

    // websocket path default for HiveMQ-style wss URLs without path
    try {
      const probe = new URL(
        normalizedUrl.replace(/^mqtts:/i, "https:").replace(/^mqtt:/i, "http:")
      );
      if (
        (normalizedUrl.startsWith("wss:") || normalizedUrl.startsWith("ws:")) &&
        (!probe.pathname || probe.pathname === "/")
      ) {
        options.path = "/mqtt";
      }
    } catch {
      /* ignore path helper */
    }

    client = mqtt.connect(normalizedUrl, options);
  } catch (err) {
    setState("error", err.message);
    console.error("[mqtt] failed to start:", err.message);
    return {
      stop() {},
      getStatus,
    };
  }

  client.on("connect", () => {
    lastError = null;
    setState("connected", null);
    console.log("[mqtt] connected");
    client.subscribe(subTopic, { qos: subQos }, (err) => {
      if (err) {
        setState("error", err.message);
        console.error("[mqtt] subscribe failed:", err.message);
        return;
      }
      console.log(`[mqtt] subscribed → ${subTopic}`);
      emit(getStatus());
    });
  });

  client.on("reconnect", () => {
    setState("reconnecting");
  });

  client.on("offline", () => {
    setState("offline");
  });

  client.on("close", () => {
    if (state !== "stopped") setState("closed");
  });

  client.on("error", (err) => {
    setState("error", err.message || "MQTT error");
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

  // initial status for SSE clients that connect early
  emit(getStatus());

  return {
    stop() {
      state = "stopped";
      try {
        client.end(true);
      } catch {
        /* ignore */
      }
    },
    getStatus,
  };
}

module.exports = { startMqttIngest, normalizeMqttUrl };
