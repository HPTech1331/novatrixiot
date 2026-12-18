/**
 * Opens a free public HTTPS URL to this machine's local server (port 3000).
 * Keep `npm start` running in another terminal, then run: npm run public
 *
 * Uses npx localtunnel (not a production dependency — keeps deploy audit clean).
 */
const { spawn } = require("child_process");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const subdomain = process.env.PUBLIC_SUBDOMAIN || undefined;
const root = path.join(__dirname, "..");

function main() {
  console.log(`[public] tunneling local port ${PORT} via npx localtunnel…`);
  console.log("Make sure the app is already running: npm start");

  const args = ["--yes", "localtunnel", "--port", String(PORT)];
  if (subdomain) {
    args.push("--subdomain", subdomain);
  }

  const child = spawn("npx", args, {
    cwd: root,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });

  const stop = () => {
    try {
      child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  child.on("error", (err) => {
    console.error("[public] failed:", err.message || err);
    console.error("Try manually: npx localtunnel --port", PORT);
    process.exit(1);
  });

  child.on("exit", (code) => {
    process.exit(code || 0);
  });
}

main();
