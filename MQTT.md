# MQTT setup — EMQX (`broker.emqx.io`)

Live ingest uses the **server only**. The browser never talks to the broker.

```text
Machine / device  →  MQTT  →  Node server (npm start)  →  browser (SSE)
                              ↑
                     MQTT_URL + MQTT_TOPIC
```

## Current project defaults

| Key | Value |
|-----|--------|
| `MQTT_URL` | `mqtts://broker.emqx.io:8883` |
| `MQTT_TOPIC` | `sensors/h2/demo` |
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
MQTT_QOS=1
```

Then:

```bash
npm start
```

Never commit `.env`.

---

## 2) Render (required for the live site)

Local `.env` is **not** uploaded to Render. Set env vars on the host:

1. https://dashboard.render.com  
2. Open your web service  
3. **Environment** → add / edit:

| Key | Value |
|-----|--------|
| `MQTT_URL` | `mqtts://broker.emqx.io:8883` |
| `MQTT_TOPIC` | `sensors/h2/demo` |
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
https://YOUR-SERVICE.onrender.com/api/health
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
    "brokerHost": "broker.emqx.io:8883"
  }
}
```

| `mqtt.state` | Meaning |
|-------------|---------|
| `disabled` | `MQTT_URL` still missing on Render |
| `connecting` / `reconnecting` | URL set, still handshaking |
| `connected` | Broker OK — badge should show **Live · MQTT** |
| `error` | Bad URL or network — check `hint` and Render logs |

---

## 4) Publish a test message

From any MQTT client (EMQX online tools, mosquitto_pub, machine firmware), publish JSON to topic **`sensors/h2/demo`**:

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

Broker: `broker.emqx.io`  
Port: `8883` (TLS) or `1883` (plain)  
Topic: `sensors/h2/demo`

Within a second the live dashboard should update. History stores the reading.

---

## 5) Still stuck?

1. Render → **Logs** — look for `[mqtt] connected` or `[mqtt] error: …`  
2. Confirm the publisher topic is exactly `sensors/h2/demo`  
3. Free Render dynos sleep — first request can take ~30s; MQTT reconnects after wake  
4. Admin **Replay** button still works without MQTT (injects sample data)
