/**
 * Opens a free public HTTPS URL to this machine's local server (port 3000).
 * Keep `npm start` running in another terminal, then run: npm run public
 */
const localtunnel = require("localtunnel");

const PORT = Number(process.env.PORT) || 3000;
const subdomain = process.env.PUBLIC_SUBDOMAIN || undefined;

async function main() {
  console.log(`[public] tunneling local port ${PORT}…`);
  const tunnel = await localtunnel({
    port: PORT,
    subdomain,
  });

  console.log("");
  console.log("========================================");
  console.log(` Public URL: ${tunnel.url}`);
  console.log("========================================");
  console.log("Share that link. Login is still required.");
  console.log("Keep this process running while you need public access.");
  console.log("Press Ctrl+C to close the tunnel.");
  console.log("");

  tunnel.on("close", () => {
    console.log("[public] tunnel closed");
    process.exit(0);
  });

  tunnel.on("error", (err) => {
    console.error("[public] tunnel error:", err.message || err);
  });

  const stop = () => {
    try {
      tunnel.close();
    } catch {
      /* ignore */
    }
    process.exit(0);
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error("[public] failed:", err.message || err);
  console.error("Make sure the app is already running: npm start");
  process.exit(1);
});
