# H2 Live Sensors

Secure live dashboard for machine MQTT data:

- **Login page** (HTTP-only cookie + JWT)
- **Free database**: local file (`data/h2-db.json`) **or** Supabase Postgres (`DATABASE_URL`)
- **Passwords hashed** with bcrypt (never stored plain)
- **MQTT credentials stay on the server** (not in the browser)

## Quick start

```bash
npm install
npm start
```

Open: [http://localhost:3000](http://localhost:3000)

**Default login**

- Username: `admin`
- Password: `ChangeMe123!`

Change these in `.env` before real use.

## Make it public

The server already listens on **all interfaces** (`HOST=0.0.0.0`).

### 1) Same Wi‑Fi / LAN
After `npm start`, check the console for a line like:

```text
[server] LAN  http://192.168.x.x:3000
```

Open that URL from phones/PCs on the same network. Allow Node.js through Windows Firewall if prompted.

### 2) Internet (free HTTPS tunnel)
Keep the app running, then in a **second** terminal:

```bash
npm start
npm run public
```

`npm run public` prints a public URL (via localtunnel), for example `https://something.loca.lt`.

- Share that link — **login is still required**
- Leave both terminals open while you need public access
- Optional: set `PUBLIC_SUBDOMAIN=your-name` in `.env` for a stabler subdomain (may already be taken)

### 3) Real hosting + custom domain (**novatrixiot.in**)
This app is production-ready for **Render**, **Railway**, or **Docker**.

- GitHub repo: [HPTech1331/novatrixiot](https://github.com/HPTech1331/novatrixiot)
- Push from this PC: **[GITHUB.md](./GITHUB.md)**
- Full deploy steps: **[DEPLOY.md](./DEPLOY.md)**
- **GoDaddy DNS (novatrixiot.in):** **[GODADDY.md](./GODADDY.md)** — point domain at **Render**, not GitHub Pages
- Health check: `GET /api/health`
- Config files included: `render.yaml`, `railway.toml`, `Dockerfile`, `Procfile`

**Do not use GitHub Pages** for `novatrixiot.in` (Pages cannot run this Node server). Remove the custom domain under repo **Settings → Pages**, then host on Render and set DNS in GoDaddy (see **GODADDY.md**).

**Short path (Render):** push to [HPTech1331/novatrixiot](https://github.com/HPTech1331/novatrixiot) → New Web Service → set env vars → add custom domain `novatrixiot.in` → update GoDaddy DNS away from `160.153.0.67` to the records Render shows.

Secrets stay in host environment variables (never in the browser).

## Free database options

| Option | What we use | Notes |
|---|---|---|
| **Local file DB (default)** | `data/h2-db.json` | Free, zero setup, works offline |
| **Supabase** | Free Postgres via `DATABASE_URL` | **Built in** — see **[SUPABASE.md](./SUPABASE.md)** |
| **MongoDB Atlas** | Free M0 cluster | Not wired; prefer Supabase |
| **AWS RDS / DynamoDB** | Paid / free-tier limited | Use when you outgrow free tiers |

You do **not** need AWS to run this project.

### Supabase (recommended cloud upgrade)

Already supported in code. Short path:

1. Create a free project at [supabase.com](https://supabase.com)
2. Copy the Postgres **URI** (Settings → Database)
3. Set in `.env` or Render Environment:

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@db.xxxx.supabase.co:5432/postgres
```

4. `npm start` — console shows `[db] postgres → …`  
5. Optional SQL: [`supabase/schema.sql`](./supabase/schema.sql) (auto-migrated on boot by default)

Full steps: **[SUPABASE.md](./SUPABASE.md)**

### Later: AWS sketch
1. Run this Node app on **EC2**, **Lightsail**, or **Elastic Beanstalk**
2. Move secrets to **environment variables** or **Secrets Manager**
3. Point storage at **RDS Postgres** or **DynamoDB** when traffic grows
4. Put **HTTPS** in front (ALB / CloudFront)

## Security model

- Browser only talks to **your server** (`/api/...`)
- Server connects to HiveMQ and **saves every message**
- Dashboard gets live updates over **SSE** (`/api/stream`)
- User passwords: **bcrypt hashes** in the DB (file or Supabase)
- MQTT password: **`.env` only** (gitignored)

## API (after login)

- `POST /api/login` `{ "username", "password" }`
- `POST /api/logout`
- `GET /api/me`
- `GET /api/readings?limit=50`
- `GET /api/readings/latest`
- `GET /api/status`
- `GET /api/stream` (live Server-Sent Events)
- `POST /api/users` (admin) create another user
- `DELETE /api/readings` (admin) wipe stored readings

## Example MQTT payload

Topic: `sensors/h2/demo`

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

## Config

Edit `.env` (see `.env.example`):

- `ADMIN_USERNAME` / `ADMIN_PASSWORD`
- `JWT_SECRET` (long random string)
- **MQTT (HiveMQ Cloud):** `MQTT_URL=wss://a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884/mqtt`, `MQTT_TOPIC=sensors/h2/demo`
- Username `HQ` + password in `.env` / Render Environment (never commit the password)
- App port: `PORT=3000`
- Full MQTT notes: **[MQTT.md](./MQTT.md)**
- Optional Postgres tooling: `prisma/schema.prisma` (`npm run prisma:generate` / `prisma:studio`)

## Domain docs (`novatrixiot.in`)

| Doc | Purpose |
|-----|---------|
| **[GODADDY.md](./GODADDY.md)** | GoDaddy DNS: what to add for **Render**, what **not** to add (GitHub Pages) |
| **[DEPLOY.md](./DEPLOY.md)** | Render / Railway / Docker go-live |
| **[GITHUB.md](./GITHUB.md)** | Push this folder to GitHub + turn off Pages |

**Flow:** domain stays on GoDaddy → app runs on Render → code lives on GitHub. DNS points to Render, not GitHub Pages.

## Notes

- Use **`npm start`**, not a raw `file://` open of `index.html`
- Readings are capped around 5,000 rows in the local file store
- For multi-user production, move to Postgres/Supabase and rotate the default admin password
