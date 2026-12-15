# MQTT setup — EMQX (`broker.emqx.io`)

Live ingest uses the **server only**. The browser never talks to the broker.

```text
Machine / MQTT box  →  topic sensors/h2/demo  →  Node server (Render)
                              ↓
                     save reading + live dashboard
                              ↓
                     ACK publish → mqttstest/data/
```

## Current project defaults

| Key | Value |
|-----|--------|
| `MQTT_URL` | `mqtts://broker.emqx.io:8883` |
| `MQTT_TOPIC` | `sensors/h2/demo` (subscribe / receive) |
| `MQTT_ACK_TOPIC` | `mqttstest/data/` (publish ACK after each message) |
| `MQTT_USERNAME` | *(empty — public EMQX allows anonymous)* |
| `MQTT_PASSWORD` | *(empty)* |
| `MQTT_QOS` | `1` |

Port **8883** = MQTT over TLS (`mqtts://`).  
Other EMQX public endpoints if you need them later:

- TCP plain: `mqtt://broker.emqx.io:1883`
- WebSocket TLS: `wss://broker.emqx.io:8084/mqtt`

---

## 1) Local PC

Copy `.env.example` → `.env` (if you do not already have `.env`) and keep:

```env
MQTT_URL=mqtts://broker.emqx.io:8883
MQTT_USERNAME=
MQTT_PASSWORD=
MQTT_TOPIC=sensors/h2/demo
MQTT_ACK_TOPIC=mqttstest/data/
MQTT_QOS=1
```

Then:

```bash
npm start
```

Never commit `.env`.

**Important:** your local `.env` must use the **same broker** as the MQTT box.  
If local points at HiveMQ Cloud but the box publishes to `broker.emqx.io`, local will never see those messages.

---

## 2) Render (required for the live site)

Local `.env` is **not** uploaded to Render. Set env vars on the host:

1. https://dashboard.render.com  
2. Open your web service (**novatrixiot** / h2-live-sensors)  
3. **Environment** → add / edit:

| Key | Value |
|-----|--------|
| `MQTT_URL` | `mqtts://broker.emqx.io:8883` |
| `MQTT_TOPIC` | `sensors/h2/demo` |
| `MQTT_ACK_TOPIC` | `mqttstest/data/` |
| `MQTT_USERNAME` | leave empty (or delete) |
| `MQTT_PASSWORD` | leave empty (or delete) |
| `MQTT_QOS` | `1` |

4. **Save Changes**  
5. **Manual Deploy** → **Deploy latest commit** (env changes need a restart)

`render.yaml` in this repo already sets these defaults for Blueprint deploys. If the service was created earlier, still confirm the values in the Environment UI once.

---

## 3) Confirm MQTT is connected

Open (no login needed):

```text
https://novatrixiot.onrender.com/api/health
```

You want something like:

```json
{
  "ok": true,
  "mqtt": {
    "configured": true,
    "state": "connected",
    "connected": true,
    "topic": "sensors/h2/demo",
    "ackTopic": "mqttstest/data/",
    "brokerHost": "broker.emqx.io:8883",
    "messageCount": 0,
    "lastMessageAt": null
  }
}
```

| `mqtt.state` | Meaning |
|-------------|---------|
| `disabled` | `MQTT_URL` still missing on Render |
| `connecting` / `reconnecting` | URL set, still handshaking |
| `connected` | Broker OK — badge should show **Live · MQTT** |
| `error` | Bad URL or network — check `hint` and Render logs |

After you publish a test message, `messageCount` should increase and `lastMessageAt` should update.  
`lastAckAt` should also update when the ACK was published.

---

## 4) Publish a test message (MQTT box)

**Broker:** `broker.emqx.io`  
**Port:** `8883` (TLS / mqtts)  
**Protocol:** MQTT over TLS  
**Publish topic:** `sensors/h2/demo`  
**Subscribe (to see ACK):** `mqttstest/data/`

JSON body example:

```json
{
  "device": "H2-01",
  "inletTemp": 45.2,
  "outletTemp": 62.8,
  "outletRh": 18.5,
  "curingTime": 120,
  "compressorRpm": 2850,
  "compressorStatus": "running",
  "damperPosition": 42,
  "machineStatus": "ok",
  "totalRunTime": 1532.5,
  "mode": "auto",
  "totalKwh": 8420.3
}
```

### What the server does

1. Receives message on `sensors/h2/demo`
2. Saves it and pushes live update to the dashboard
3. Publishes ACK JSON to `mqttstest/data/`, for example:

```json
{
  "ok": true,
  "ack": true,
  "status": "received",
  "receivedTopic": "sensors/h2/demo",
  "readingId": 42,
  "device": "H2-01",
  "ts": "2026-12-15T14:00:00.000Z",
  "server": "h2-live-sensors"
}
```

---

## 5) Still stuck?

1. Open `https://novatrixiot.onrender.com/api/health`  
   - `brokerHost` must be **`broker.emqx.io:8883`** (not HiveMQ Cloud)  
   - `state` must be **`connected`**
2. Render → **Logs** — look for:
   - `[mqtt] connected`
   - `[mqtt] subscribed → sensors/h2/demo`
   - `[mqtt] message #1 on sensors/h2/demo`
   - `[mqtt] ACK published → mqttstest/data/`
3. Confirm the MQTT box **publish** topic is exactly `sensors/h2/demo` (no extra spaces)
4. Free Render dynos sleep — open the site first so the service wakes; MQTT reconnects after wake
5. Admin **Replay** button still works without MQTT (injects sample data)

### Common mismatch

| Publisher (MQTT box) | Server `MQTT_URL` | Result |
|----------------------|-------------------|--------|
| EMQX `broker.emqx.io` | EMQX `mqtts://broker.emqx.io:8883` | ✅ works |
| EMQX `broker.emqx.io` | HiveMQ Cloud URL | ❌ never receives |
| HiveMQ Cloud | EMQX | ❌ never receives |
