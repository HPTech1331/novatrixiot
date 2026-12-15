/**
 * Quick local check: is the server up?
 * Usage: npm start  (other terminal) → npm run health
 */
const port = Number(process.env.PORT) || 3000;
const url = process.env.HEALTH_URL || `http://127.0.0.1:${port}/api/health`;

async function main() {
  try {
    const res = await fetch(url);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[health] FAIL ${res.status}`, body);
      process.exit(1);
    }
    console.log("[health] OK", body);
    if (body.mqtt) {
      console.log(
        `[mqtt] state=${body.mqtt.state} configured=${body.mqtt.configured} connected=${body.mqtt.connected}`
      );
      if (body.mqtt.hint) console.log(`[mqtt] hint: ${body.mqtt.hint}`);
      if (body.mqtt.state === "disabled" || body.mqtt.configured === false) {
        console.warn("[mqtt] Set MQTT_URL / MQTT_USERNAME / MQTT_PASSWORD on the host (Render Environment).");
      }
    }
    process.exit(0);
  } catch (err) {
    console.error("[health] FAIL", err.message || err);
    console.error("Start the app first: npm start");
    process.exit(1);
  }
}

main();
