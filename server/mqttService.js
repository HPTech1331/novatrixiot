const mqtt = require("mqtt");
const db = require("./db");

function trimEnv(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

/**
 * Normalize common HiveMQ / EMQX / broker URL forms.
 * Accepts mqtt://, mqtts://, ws://, wss:// (with optional /mqtt path).
 */
function normalizeMqttUrl(raw) {
  const url = trimEnv(raw);
  if (!url) return null;

  // People sometimes paste the host only (e.g. broker.emqx.io:8883)
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    const host = url.replace(/^\/+/, "");
    // bare host:8883 or host without port → prefer TLS MQTT
    if (/:8883\b/.test(host) || !/:\d+/.test(host)) {
      return `mqtts://${host.includes(":") ? host : `${host}:8883`}`;
    }
    if (/:8084\b/.test(host)) {
      return `wss://${host}/mqtt`;
    }
    if (/:1883\b/.test(host)) {
      return `mqtt://${host}`;
    }
    return `mqtts://${host}`;
  }
  return url;
}

function buildStatus({
  state,
  lastError,
  topic,
  ackTopic,
  url,
  configured,
  lastMessageAt,
  messageCount,
  lastAckAt,
  lastAckError,
}) {
  const connected = state === "connected";
  let hint = null;
  if (!configured || state === "disabled") {
    hint =
      "Set MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD, MQTT_TOPIC in Render → Environment, then Manual Deploy. Example: MQTT_URL=wss://….s1.eu.hivemq.cloud:8884/mqtt MQTT_TOPIC=sensors/h2/demo";
  } else if (state === "error" && lastError) {
    hint = lastError;
  } else if (state === "connecting" || state === "reconnecting") {
    hint = "Connecting to broker…";
  } else if (connected) {
    const parts = [];
    if (topic) parts.push(`Subscribed to ${topic}`);
    if (ackTopic) parts.push(`ACK → ${ackTopic}`);
    if (messageCount) parts.push(`${messageCount} msg(s) received`);
    hint = parts.join(" · ") || "Connected";
  }

  // Never expose password; only show scheme+host for debugging
  let brokerHost = null;
  if (url) {
    try {
      const u = new URL(url.replace(/^mqtts:/i, "https:").replace(/^mqtt:/i, "http:").replace(/^wss:/i, "https:").replace(/^ws:/i, "http:"));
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
    ackTopic: ackTopic || null,
    brokerHost,
    lastError: lastError || null,
    lastMessageAt: lastMessageAt || null,
    messageCount: messageCount || 0,
    lastAckAt: lastAckAt || null,
    lastAckError: lastAckError || null,
    hint,
  };
}

function startMqttIngest({
  url,
  username,
  password,
  topic,
  ackTopic,
  cmdTopic,
  qos = 1,
  onReading,
  onStatus,
}) {
  const normalizedUrl = normalizeMqttUrl(url);
  const user = trimEnv(username) || undefined;
  const pass = trimEnv(password) || undefined;
  const subTopic = trimEnv(topic) || "sensors/h2/demo";
  const publishAckTopic = trimEnv(ackTopic) || "mqttstest/data/";
  const publishCmdTopic = trimEnv(cmdTopic) || "sensors/h2/cmd";
  const qosNum = Number(qos);
  const subQos = Number.isFinite(qosNum) ? qosNum : 1;

  let lastMessageAt = null;
  let messageCount = 0;
  let lastAckAt = null;
  let lastAckError = null;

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
      "[mqtt] On Render: Dashboard → Environment → set MQTT_URL (HiveMQ wss://…:8884/mqtt), MQTT_USERNAME=HQ, MQTT_PASSWORD, MQTT_TOPIC=sensors/h2/demo"
    );
    const status = buildStatus({
      state: "disabled",
      lastError: null,
      topic: subTopic,
      ackTopic: publishAckTopic,
      url: null,
      configured: false,
      lastMessageAt,
      messageCount,
      lastAckAt,
      lastAckError,
    });
    return {
      stop() {},
      getStatus: () => status,
      publishCommand() {
        return Promise.reject(new Error("MQTT is not configured"));
      },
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
      ackTopic: publishAckTopic,
      url: normalizedUrl,
      configured: true,
      lastMessageAt,
      messageCount,
      lastAckAt,
      lastAckError,
    });

  const setState = (next, errMsg = null) => {
    state = next;
    if (errMsg !== null) lastError = errMsg;
    emit(getStatus());
  };

  const clientId = `h2-server-${Math.random().toString(16).slice(2, 10)}`;

  console.log(
    `[mqtt] connecting → ${normalizedUrl.replace(/:[^:@/]+@/, ":***@")} as ${user || "(anonymous)"}`
  );
  console.log(`[mqtt] subscribe → ${subTopic} (qos ${subQos})`);
  console.log(`[mqtt] ack topic → ${publishAckTopic || "(disabled)"}`);
  console.log(`[mqtt] cmd topic → ${publishCmdTopic || "(disabled)"}`);

  try {
    const options = {
      clientId,
      keepalive: 30,
      clean: true,
      reconnectPeriod: 3000,
      connectTimeout: 30_000,
      protocolVersion: 4,
      rejectUnauthorized: true,
    };

    // Only send credentials when non-empty (EMQX public is anonymous)
    if (user) options.username = user;
    if (pass) options.password = pass;

    // websocket path default for HiveMQ/EMQX-style wss URLs without path
    try {
      const probe = new URL(
        normalizedUrl
          .replace(/^mqtts:/i, "https:")
          .replace(/^mqtt:/i, "http:")
          .replace(/^wss:/i, "https:")
          .replace(/^ws:/i, "http:")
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

  function publishAck(msgTopic, reading, parsed) {
    if (!publishAckTopic || !client || !client.connected) return;

    const device =
      (parsed && (parsed.device || parsed.deviceId || parsed.id)) ||
      reading?.device ||
      null;

    const ack = {
      ok: true,
      ack: true,
      status: "received",
      receivedTopic: msgTopic,
      readingId: reading?.id ?? null,
      device: device != null ? String(device) : null,
      ts: new Date().toISOString(),
      server: "h2-live-sensors",
    };

    const body = JSON.stringify(ack);
    client.publish(publishAckTopic, body, { qos: subQos, retain: false }, (err) => {
      if (err) {
        lastAckError = err.message || "ACK publish failed";
        console.error("[mqtt] ACK publish failed:", lastAckError);
      } else {
        lastAckAt = new Date().toISOString();
        lastAckError = null;
        console.log(`[mqtt] ACK published → ${publishAckTopic}`);
      }
      emit(getStatus());
    });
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

    messageCount += 1;
    lastMessageAt = new Date().toISOString();
    console.log(
      `[mqtt] message #${messageCount} on ${msgTopic} (${payloadText.length} bytes)`
    );

    // insertReading is async (file or Postgres)
    Promise.resolve(db.insertReading(msgTopic, payloadText, parsed))
      .then((reading) => {
        if (typeof onReading === "function") onReading(reading);
        try {
          publishAck(msgTopic, reading, parsed);
        } catch (err) {
          lastAckError = err.message || "ACK error";
          console.error("[mqtt] ACK error:", lastAckError);
        }
        emit(getStatus());
      })
      .catch((err) => {
        console.error("[mqtt] failed to save reading:", err.message);
        try {
          publishAck(msgTopic, null, parsed);
        } catch (ackErr) {
          lastAckError = ackErr.message || "ACK error";
          console.error("[mqtt] ACK error:", lastAckError);
        }
        emit(getStatus());
      });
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
