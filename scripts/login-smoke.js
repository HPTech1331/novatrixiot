/**
 * Force-reset admin password and verify /api/login on a temporary server.
 * Usage: npm run login-smoke
 */
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const username = process.env.ADMIN_USERNAME || "admin";
const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";
const port = Number(process.env.LOGIN_SMOKE_PORT) || 3099;
const host = "127.0.0.1";

function request(method, urlPath, body, cookie) {
  const payload = body ? JSON.stringify(body) : null;
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host,
        port,
        path: urlPath,
        method,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
          ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
        },
        timeout: 10000,
      },
      (res) => {
        let raw = "";
        res.on("data", (c) => {
          raw += c;
        });
        res.on("end", () => {
          let data = {};
          try {
            data = raw ? JSON.parse(raw) : {};
          } catch {
            data = { raw: raw.slice(0, 200) };
          }
          resolve({
            status: res.statusCode,
            data,
            setCookie: res.headers["set-cookie"] || [],
          });
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (payload) req.write(payload);
    req.end();
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitHealth(child, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const h = await request("GET", "/api/health");
      if (h.status === 200) return h;
    } catch {
      /* retry */
    }
    if (child && child.exitCode !== null) {
      throw new Error("server exited early code=" + child.exitCode);
    }
    await sleep(250);
  }
  throw new Error("server did not become healthy");
}

async function main() {
  // Reset DB password before starting server child (must init pool/file first)
  const db = require("../server/db");
  await db.init();
  const reset = await db.forceSetAdminPassword(username, password);
  const user = await db.findUserByUsername(username);
  const ok = Boolean(user && (await db.verifyPassword(user, password)));
  console.log("[login-smoke] reset", {
    ...reset,
    ok,
    dbPath: db.dbPath,
    driver: db.getInfo()?.driver,
  });
  if (!ok) {
    console.error("[login-smoke] password still invalid after reset");
    process.exit(1);
  }

  const child = spawn(process.execPath, [path.join(__dirname, "..", "server", "index.js")], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      PORT: String(port),
      HOST: host,
      COOKIE_SECURE: "false",
      ADMIN_USERNAME: username,
      ADMIN_PASSWORD: password,
      MQTT_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let logs = "";
  child.stdout.on("data", (d) => {
    logs += d.toString();
  });
  child.stderr.on("data", (d) => {
    logs += d.toString();
  });

  try {
    const health = await waitHealth(child);
    console.log("[login-smoke] health", health.status, health.data?.ok);

    const bad = await request("POST", "/api/login", {
      username,
      password: "not-the-real-password",
    });
    console.log("[login-smoke] bad password", bad.status, bad.data?.error);

    const login = await request("POST", "/api/login", { username, password });
    console.log("[login-smoke] login", {
      status: login.status,
      ok: login.data?.ok,
      error: login.data?.error,
      user: login.data?.user,
      hasCookie: (login.setCookie || []).some((c) => String(c).includes("h2_token")),
    });

    if (login.status !== 200 || !login.data?.ok) {
      console.error("[login-smoke] LOGIN FAILED");
      console.error(logs.slice(-1500));
      process.exitCode = 3;
      return;
    }

    const cookieHeader = (login.setCookie || [])
      .map((c) => String(c).split(";")[0])
      .join("; ");
    const me = await request("GET", "/api/me", null, cookieHeader);
    console.log("[login-smoke] me", me.status, me.data?.user || me.data);

    if (me.status !== 200) {
      console.error("[login-smoke] session cookie failed");
      console.error(logs.slice(-1500));
      process.exitCode = 4;
      return;
    }

    console.log("[login-smoke] OK");
    console.log(
      JSON.stringify(
        {
          username,
          localUrl: "http://localhost:3000/login.html",
          smokeUrl: `http://127.0.0.1:${port}/login.html`,
        },
        null,
        2
      )
    );
  } catch (err) {
    console.error("[login-smoke] error", err.message || err);
    console.error(logs.slice(-2000));
    process.exitCode = 1;
  } finally {
    try {
      child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        /* ignore */
      }
      process.exit(process.exitCode || 0);
    }, 400);
  }
}

main().catch((err) => {
  console.error("[login-smoke] fatal", err.message || err);
  process.exit(1);
});
