/**
 * Quick load check for server modules (no long-running process).
 */
try {
  require("../server/db");
  require("../server/samplePayload");
  require("../server/mqttService");
  console.log("[smoke] modules OK");
  process.exit(0);
} catch (err) {
  console.error("[smoke] FAIL:", err && err.stack ? err.stack : err);
  process.exit(1);
}
