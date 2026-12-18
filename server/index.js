const path = require("path");
const os = require("os");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const db = require("./db");
const { startMqttIngest } = require("./mqttService");
const {
  buildValidPayload,
  normalizeToValid,
  isValidPayload,
  payloadToJson,
} = require("./samplePayload");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const JWT_SECRET = process.env.JWT_SECRET || "dev-insecure-secret";
const TOKEN_HOURS = Number(process.env.TOKEN_HOURS) || 12;
const ROOT = path.join(__dirname, "..");
const adminUser = process.env.ADMIN_USERNAME || "admin";
const adminPass = process.env.ADMIN_PASSWORD || "ChangeMe123!";

function listLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const net of entries || []) {
      const family = typeof net.family === "string" ? net.family : String(net.family);
      if ((family === "IPv4" || family === "4") && !net.internal && net.address) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

function requestIsHttps(req) {
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return proto === "https";
}

async function boot() {
  const dbInfo = await db.init();
  const seed = await db.ensureAdmin(adminUser, adminPass);
  if (seed.created) {
    console.log(`[auth] created admin user "${seed.username}"`);
  } else if (seed.updated) {
    console.log(`[auth] synced admin password for "${seed.username}" from ADMIN_PASSWORD`);
  } else {
    console.log(`[auth] admin user "${seed.username || adminUser}" ready`);
  }

  const app = express();
  app.disable("x-powered-by");
  // Needed when public via reverse proxy / HTTPS tunnel (localtunnel, ngrok, Cloudflare, etc.)
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "256kb" }));
  app.use(cookieParser());

  const sseClients = new Set();

  function broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  const mqttHandle = startMqttIngest({
    url: process.env.MQTT_URL,
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    topic: process.env.MQTT_TOPIC || "sensors/h2/demo",
    // When a message arrives on MQTT_TOPIC, publish an ACK JSON here
    ackTopic: process.env.MQTT_ACK_TOPIC || "mqttstest/data/",
    qos: Number(process.env.MQTT_QOS || 1),
    onReading(reading) {
      broadcast("reading", reading);
    },
    onStatus(status) {
      broadcast("mqtt", status);
    },
  });

  function signToken(user) {
    return jwt.sign(
      { sub: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: `${TOKEN_HOURS}h` }
    );
  }

  function cookieSecure(req) {
    // Never mark Secure on plain HTTP — browsers drop the cookie and login "fails".
    // COOKIE_SECURE=false forces off; otherwise follow real HTTPS (incl. Render proxy).
    if (process.env.COOKIE_SECURE === "false") return false;
    return requestIsHttps(req);
  }

  function setAuthCookie(req, res, token) {
    res.cookie("h2_token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: cookieSecure(req),
      path: "/",
      maxAge: TOKEN_HOURS * 60 * 60 * 1000,
    });
  }

  function clearAuthCookie(req, res) {
    res.clearCookie("h2_token", {
      httpOnly: true,
      sameSite: "lax",
      secure: cookieSecure(req),
      path: "/",
    });
  }

  function readToken(req) {
    const header = req.headers.authorization || "";
    if (header.startsWith("Bearer ")) return header.slice(7);
    if (req.cookies?.h2_token) return req.cookies.h2_token;
    return null;
  }

  async function requireAuth(req, res, next) {
    const token = readToken(req);
    if (!token) {
      return res.status(401).json({ error: "Login required" });
    }
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const user = await db.findUserById(payload.sub);
      if (!user) return res.status(401).json({ error: "Invalid session" });
      req.user = user;
      return next();
    } catch {
      return res.status(401).json({ error: "Session expired" });
    }
  }

  function requireAdmin(req, res, next) {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin only" });
    }
    return next();
  }

  // Load balancers / Render / Railway health checks (no auth)
  app.get("/api/health", (req, res) => {
    const mqtt = mqttHandle.getStatus();
    const info = db.getInfo();
    res.json({
      ok: true,
      service: "h2-live-sensors",
      time: new Date().toISOString(),
      db: {
        driver: info.driver,
        ready: Boolean(info.ready),
        label: info.label || null,
      },
      mqtt: {
        state: mqtt.state,
        connected: Boolean(mqtt.connected),
        configured: Boolean(mqtt.configured),
        topic: mqtt.topic || null,
        brokerHost: mqtt.brokerHost || null,
        hint: mqtt.hint || null,
      },
    });
  });

  // ---------- Auth API ----------
  app.post("/api/login", async (req, res) => {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");

    if (!username || !password) {
      return res.status(400).json({ error: "Username and password required" });
    }

    try {
      const user = await db.findUserByUsername(username);
      if (!user || !(await db.verifyPassword(user, password))) {
        return res.status(401).json({ error: "Invalid username or password" });
      }

      const token = signToken(user);
      setAuthCookie(req, res, token);
      return res.json({
        ok: true,
        token,
        user: { id: user.id, username: user.username, role: user.role },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Login failed" });
    }
  });

  app.post("/api/logout", (req, res) => {
    clearAuthCookie(req, res);
    res.json({ ok: true });
  });

  app.get("/api/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.post("/api/users", requireAuth, requireAdmin, async (req, res) => {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    const role = req.body?.role === "admin" ? "admin" : "user";

    if (!username || username.length < 3) {
      return res.status(400).json({ error: "Username must be at least 3 characters" });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    if (await db.findUserByUsername(username)) {
      return res.status(409).json({ error: "Username already exists" });
    }

    try {
      const user = await db.createUser(username, password, role);
      return res.status(201).json({
        user: { id: user.id, username: user.username, role: user.role },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Could not create user" });
    }
  });

  // ---------- Data API ----------
  app.get("/api/status", requireAuth, async (req, res) => {
    const info = db.getInfo();
    res.json({
      mqtt: mqttHandle.getStatus(),
      readings: await db.countReadings(),
      db: {
        driver: info.driver,
        label: info.label || null,
        file: info.driver === "file" ? path.basename(db.dbPath || "") : null,
      },
      dbFile: info.driver === "file" ? path.basename(db.dbPath || "") : info.label,
    });
  });

  app.get("/api/readings/latest", requireAuth, async (req, res) => {
    res.json({ reading: await db.getLatestReading() });
  });

  app.get("/api/readings", requireAuth, async (req, res) => {
    const limit = req.query.limit;
    const beforeId = req.query.beforeId ? Number(req.query.beforeId) : null;
    res.json({ readings: await db.listReadings({ limit, beforeId }) });
  });

  app.delete("/api/readings", requireAuth, requireAdmin, async (req, res) => {
    await db.clearReadings();
    broadcast("cleared", { ok: true });
    res.json({ ok: true });
  });

  /**
   * Replay / inject valid sensor data (admin).
   * Works without MQTT — saves to DB and pushes live SSE.
   * Body: { count?: 1-50, payload?: partial|full object }
   */
  app.post("/api/readings/replay", requireAuth, requireAdmin, async (req, res) => {
    const count = Math.min(Math.max(Number(req.body?.count) || 1, 1), 50);
    const topic = process.env.MQTT_TOPIC || "sensors/h2/demo";
    const baseInput =
      req.body?.payload && typeof req.body.payload === "object" && !Array.isArray(req.body.payload)
        ? req.body.payload
        : req.body && typeof req.body === "object" && !Array.isArray(req.body)
          ? (() => {
              const copy = { ...req.body };
              delete copy.count;
              delete copy.payload;
              return Object.keys(copy).length ? copy : null;
            })()
          : null;

    const readings = [];
    let prev = null;
    try {
      for (let i = 0; i < count; i += 1) {
        const payload = baseInput
          ? normalizeToValid({ ...(prev || {}), ...baseInput, ...(i === 0 ? baseInput : {}) })
          : buildValidPayload({}, prev);
        // drift between multi-count samples
        if (count > 1 && i > 0) {
          const drifted = buildValidPayload(baseInput || {}, prev);
          Object.assign(payload, drifted);
        }
        if (!isValidPayload(payload)) {
          return res.status(400).json({ error: "Payload is not valid sensor data" });
        }
        const text = payloadToJson(payload);
        const reading = await db.insertReading(topic, text, payload);
        broadcast("reading", reading);
        readings.push(reading);
        prev = payload;
      }
    } catch (err) {
      return res.status(500).json({ error: err.message || "Replay failed" });
    }

    return res.status(201).json({
      ok: true,
      count: readings.length,
      valid: true,
      reading: readings[readings.length - 1] || null,
      readings,
    });
  });

  app.get("/api/stream", requireAuth, (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const mqttStatus = mqttHandle.getStatus();
    res.write(`event: mqtt\ndata: ${JSON.stringify(mqttStatus)}\n\n`);

    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(`: ping\n\n`);
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on("close", () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Protect dashboard HTML — unauthenticated browsers always land on login
  function sendLogin(req, res) {
    clearAuthCookie(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.redirect(302, "/login.html");
  }

  async function getSessionUser(req) {
    const token = readToken(req);
    if (!token) return null;
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const user = await db.findUserById(payload.sub);
      return user || null;
    } catch {
      return null;
    }
  }

  function sendDashboard(res, fileName) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.sendFile(path.join(ROOT, fileName));
  }

  // Public entry: always open login first (no cookie peek on "/")
  app.get("/", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.redirect(302, "/login.html");
  });

  app.get(["/app", "/dashboard", "/index.html"], async (req, res) => {
    if (!(await getSessionUser(req))) return sendLogin(req, res);
    return sendDashboard(res, "index.html");
  });

  app.get(["/history", "/history.html"], async (req, res) => {
    if (!(await getSessionUser(req))) return sendLogin(req, res);
    return sendDashboard(res, "history.html");
  });

  // Public browser assets only — never expose data/, server/, .env, package files
  const PUBLIC_ASSETS = new Set([
    "login.html",
    "login.js",
    "login.css",
    "styles.css",
    "app.js",
    "history.js",
  ]);

  app.get("/login.html", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.sendFile(path.join(ROOT, "login.html"));
  });

  app.use(async (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();

    const rawPath = String(req.path || "").split("?")[0];
    const normalized = path.posix.normalize(rawPath).toLowerCase();
    const base = path.posix.basename(normalized);

    // Block path tricks and private trees
    if (
      normalized.includes("..") ||
      normalized.startsWith("/data") ||
      normalized.startsWith("/server") ||
      normalized.startsWith("/scripts") ||
      normalized.startsWith("/node_modules") ||
      base.startsWith(".env") ||
      base.endsWith(".json") ||
      base.endsWith(".md") ||
      base.endsWith(".toml") ||
      base.endsWith(".yaml") ||
      base.endsWith(".yml") ||
      base === "dockerfile" ||
      base === "procfile" ||
      base === "package.json" ||
      base === "package-lock.json"
    ) {
      return res.status(404).send("Not found");
    }

    // Dashboard HTML only via auth routes above (never via static)
    if (
      base === "index.html" ||
      base === "history.html" ||
      normalized === "/index" ||
      normalized === "/history" ||
      normalized === "/app" ||
      normalized === "/dashboard"
    ) {
      if (!(await getSessionUser(req))) return sendLogin(req, res);
      return sendDashboard(res, base.startsWith("history") ? "history.html" : "index.html");
    }

    if (!PUBLIC_ASSETS.has(base)) return next();

    const abs = path.join(ROOT, base);
    if (!abs.startsWith(ROOT)) return res.status(404).send("Not found");

    res.setHeader(
      "Cache-Control",
      base.endsWith(".html") ? "no-store, no-cache, must-revalidate" : "public, max-age=300"
    );
    return res.sendFile(abs, (err) => {
      if (err) return next();
    });
  });

  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "Not found" });
    }
    return res.status(404).send("Not found");
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`[server] http://localhost:${PORT}`);
    for (const url of listLanUrls(PORT)) {
      console.log(`[server] LAN  ${url}`);
    }
    if (process.env.PUBLIC_URL) {
      console.log(`[server] public ${process.env.PUBLIC_URL}`);
    }
    console.log(`[server] bound ${HOST}:${PORT} (use npm run public for an internet URL)`);
    if (dbInfo.driver === "postgres") {
      console.log(`[db] postgres → ${dbInfo.label}`);
    } else {
      console.log(`[db] file → ${db.dbPath}`);
    }
    console.log(`[mqtt] ${process.env.MQTT_TOPIC || "sensors/h2/demo"}`);
    console.log(`[login] user: ${adminUser}`);
  });

  function shutdown() {
    console.log("\n[server] shutting down…");
    mqttHandle.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000);
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

boot().catch((err) => {
  console.error("[server] failed to start:", err.message || err);
  process.exit(1);
});
