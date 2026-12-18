# MQTT setup — HiveMQ Cloud

Live ingest uses the **server only**. The browser never talks to the broker.

```text
Machine / MQTT box  →  topic sensors/h2/demo  →  Node server (Render / local)
                              ↓
                     save reading + live dashboard
                              ↓
                     ACK publish → mqttstest/data/
```

## Current project defaults

| Key | Value |
|-----|--------|
| `MQTT_URL` | `wss://a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884/mqtt` |
| `MQTT_TOPIC` | `sensors/h2/demo` (subscribe / receive) |
| `MQTT_ACK_TOPIC` | `mqttstest/data/` (publish ACK after each message) |
| `MQTT_USERNAME` | `HQ` |
| `MQTT_PASSWORD` | set in local `.env` and Render Environment (never commit) |
| `MQTT_QOS` | `1` |
| App `PORT` | `3000` |

Port **8884** = MQTT over WebSocket TLS (`wss://…/mqtt`).  
HiveMQ Cloud also supports MQTT TLS on **8883** (`mqtts://…:8883`) if you prefer that form later.

---

## 1) Local PC

Copy `.env.example` → `.env` (if you do not already have `.env`) and set:

```env
PORT=3000
MQTT_URL=wss://a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884/mqtt
MQTT_USERNAME=HQ
MQTT_PASSWORD=your-hivemq-password
MQTT_TOPIC=sensors/h2/demo
MQTT_ACK_TOPIC=mqttstest/data/
MQTT_QOS=1
```

Then:

```bash
npm start
```

Never commit `.env`.

**Important:** your local `.env` must use the **same broker + credentials** as the MQTT box.  
If the box publishes to a different cluster, local will never see those messages.

---

## 2) Render (required for the live site)

Local `.env` is **not** uploaded to Render. Set env vars on the host:

1. https://dashboard.render.com  
2. Open your web service (**novatrixiot** / h2-live-sensors)  
3. **Environment** → add / edit:

| Key | Value |
|-----|--------|
| `MQTT_URL` | `wss://a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884/mqtt` |
| `MQTT_TOPIC` | `sensors/h2/demo` |
| `MQTT_ACK_TOPIC` | `mqttstest/data/` |
| `MQTT_USERNAME` | `HQ` |
| `MQTT_PASSWORD` | your HiveMQ password (set only in Render UI) |
| `MQTT_QOS` | `1` |

4. **Save Changes**  
5. **Manual Deploy** → **Deploy latest commit** (env changes need a restart)

`render.yaml` in this repo already sets the non-secret defaults for Blueprint deploys. Always set **`MQTT_PASSWORD`** in the Environment UI (do not rely on git for secrets).

---

## 3) Confirm MQTT is connected

Open (no login needed):

```text
https://novatrixiot.onrender.com/api/health
```

or locally:

```text
http://localhost:3000/api/health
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
    "brokerHost": "a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884",
    "messageCount": 0,
    "lastMessageAt": null
  }
}
```

| `mqtt.state` | Meaning |
|-------------|---------|
| `disabled` | `MQTT_URL` still missing on the host |
| `connecting` / `reconnecting` | URL set, still handshaking |
| `connected` | Broker OK — badge should show **Live · MQTT** |
| `error` | Bad URL / user / password — check `hint` and logs |

After you publish a test message, `messageCount` should increase and `lastMessageAt` should update.  
`lastAckAt` should also update when the ACK was published.

---

## 4) Publish a test message (MQTT box)

**Broker host:** `a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud`  
**Port:** `8884` (WSS) or `8883` (mqtts)  
**Username:** `HQ`  
**Password:** (your HiveMQ password)  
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

1. Open `/api/health`  
   - `brokerHost` must be your **HiveMQ Cloud** host  
   - `state` must be **`connected`**
2. Logs — look for:
   - `[mqtt] connected`
   - `[mqtt] subscribed → sensors/h2/demo`
   - `[mqtt] message #1 on sensors/h2/demo`
   - `[mqtt] ACK published → mqttstest/data/`
3. Confirm username/password match the HiveMQ Cloud credentials
4. Confirm the MQTT box **publish** topic is exactly `sensors/h2/demo` (no extra spaces)
5. Free Render dynos sleep — open the site first so the service wakes; MQTT reconnects after wake
6. Admin **Replay** button still works without MQTT (injects sample data)

### Common mismatch

| Publisher (MQTT box) | Server `MQTT_URL` | Result |
|----------------------|-------------------|--------|
| HiveMQ Cloud (this cluster) | same `wss://…hivemq.cloud:8884/mqtt` + HQ | ✅ works |
| HiveMQ Cloud | old EMQX `broker.emqx.io` | ❌ never receives |
| EMQX public | HiveMQ Cloud | ❌ never receives |
