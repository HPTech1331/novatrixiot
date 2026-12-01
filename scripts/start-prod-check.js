/**
 * Boots the server briefly and verifies /api/health (deploy readiness).
 */
const { spawn } = require("child_process");
const path = require("path");

const PORT = 3010;
const root = path.join(__dirname, "..");
const serverPath = path.join(root, "server", "index.js");

const logs = [];
const child = spawn(process.execPath, [serverPath], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: "127.0.0.1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let settled = false;

function finish(code, msg) {
  if (settled) return;
  settled = true;
  try {
    child.kill("SIGTERM");
  } catch {
    /* ignore */
  }
  if (msg) console.log(msg);
  if (code !== 0 && logs.length) {
    console.log("[deploy-check] server log tail:");
    console.log(logs.slice(-40).join(""));
  }
  setTimeout(() => process.exit(code), 400);
}

child.stdout.on("data", (buf) => {
  const s = buf.toString();
  logs.push(s);
  process.stdout.write(s);
});
child.stderr.on("data", (buf) => {
  const s = buf.toString();
  logs.push(s);
  process.stderr.write(s);
});
child.on("error", (err) => {
  finish(1, `[deploy-check] spawn failed: ${err.message}`);
});
child.on("exit", (code) => {
  if (!settled) finish(code || 1, "[deploy-check] server exited early");
});

async function ping(attempt) {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/health`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    throw new Error(`health bad: ${res.status} ${JSON.stringify(body)}`);
  }
  return body;
}

async function waitHealthy() {
  const delays = [800, 1200, 1500, 2000, 2500, 3000];
  let lastErr = null;
  for (let i = 0; i < delays.length; i += 1) {
    await new Promise((r) => setTimeout(r, delays[i]));
    if (settled) return;
    try {
      const body = await ping(i + 1);
      finish(0, `[deploy-check] OK — ready to deploy. Health: ${JSON.stringify(body)}`);
      return;
    } catch (err) {
      lastErr = err;
      console.log(`[deploy-check] attempt ${i + 1}… ${err.message}`);
    }
  }
  finish(1, `[deploy-check] FAIL: ${lastErr ? lastErr.message : "unknown"}`);
}

waitHealthy();
setTimeout(() => finish(1, "[deploy-check] timed out"), 20000);
