# Deploy H2 Live Sensors on **novatrixiot.in**

This app is a Node.js server. GoDaddy’s default A record (`160.153.0.67`) is shared web hosting and usually **cannot** run this Node app. Deploy on a Node host, then point the domain there.

**GitHub repo:** [HPTech1331/novatrixiot](https://github.com/HPTech1331/novatrixiot)

## Do not use GitHub Pages for this domain

https://github.com/HPTech1331/novatrixiot/settings/pages is the wrong host for this app.

- GitHub Pages only serves **static** HTML/CSS/JS.
- This project needs **Node** (`npm start`) for login, MQTT, API, and live SSE.
- Errors like **DNS check unsuccessful** / **NotServedByPagesError** mean the domain is not (and should not be) pointed at Pages.

**Fix on GitHub:** Pages → Custom domain → **Remove** `novatrixiot.in` → disable Pages (Source: None).  
**Then** attach the domain on **Render** (below) and update GoDaddy DNS to Render.

More detail: **[GITHUB.md](./GITHUB.md)** · GoDaddy DNS: **[GODADDY.md](./GODADDY.md)**

## Option A — Render (recommended, free tier)

### 1. Put the code on GitHub
Repo already exists: **https://github.com/HPTech1331/novatrixiot**

In this project folder (VS Code terminal):

```bash
git init
git branch -M main
git remote add origin https://github.com/HPTech1331/novatrixiot.git
git add .
git commit -m "Deploy H2 Live Sensors"
git push -u origin main
```

If the remote already exists, use `git remote set-url origin https://github.com/HPTech1331/novatrixiot.git` instead of `git remote add`.

Do **not** commit `.env` (already gitignored). See **[GITHUB.md](./GITHUB.md)** if push needs a pull/merge first.

### 2. Create the web service
1. Open [https://dashboard.render.com](https://dashboard.render.com) and sign in.
2. **New** → **Blueprint** → connect the repo (uses `render.yaml`),  
   **or** **New** → **Web Service** → connect repo:
   - **Build:** `npm install --omit=dev`
   - **Start:** `npm start`
   - **Health check path:** `/api/health`
3. Set environment variables in the Render dashboard:

| Key | Value |
|-----|--------|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `JWT_SECRET` | long random string |
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | strong password you choose |
| `COOKIE_SECURE` | `true` |
| `PUBLIC_URL` | `https://novatrixiot.in` |
| `MQTT_URL` | `wss://a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884/mqtt` |
| `MQTT_USERNAME` | `HQ` |
| `MQTT_PASSWORD` | your HiveMQ password (set in Render UI only) |
| `MQTT_TOPIC` | `sensors/h2/demo` |
| `DATA_DIR` | `/opt/render/project/src/data` |
| `DATABASE_URL` | *(optional)* Supabase Postgres URI — see **[SUPABASE.md](./SUPABASE.md)** |
| `DB_AUTO_MIGRATE` | `true` (creates `users` + `readings` tables on boot) |

**Supabase upgrade:** set `DATABASE_URL` to your Supabase connection string. Health check then shows `"db":{"driver":"postgres",...}`. Without it, Render keeps the file DB under `DATA_DIR`.

**MQTT off on the live site?** Local `.env` is not used on Render. You must set `MQTT_*` in the Render **Environment** UI, save, and redeploy. Full fix: **[MQTT.md](./MQTT.md)**. Check `https://YOUR.onrender.com/api/health` → `mqtt.configured` should be `true` and `mqtt.state` should become `connected`.

4. Deploy. Note the URL, e.g. `https://h2-live-sensors.onrender.com` or `https://novatrixiot.onrender.com`.

### 3. Attach **novatrixiot.in**
In Render → your service → **Settings** → **Custom Domains**:
- Add `novatrixiot.in`
- Add `www.novatrixiot.in`

Render shows the exact DNS records to create.

### 4. GoDaddy DNS (replace old hosting IP)

**Full click-by-click guide:** **[GODADDY.md](./GODADDY.md)**

**Do not** add GitHub Pages DNS (`185.199.x.x` or `*.github.io`). This app needs **Render**, not Pages.

In GoDaddy → Domains → **novatrixiot.in** → **DNS**:

| Type | Name | Data | Notes |
|------|------|------|--------|
| **CNAME** | `www` | `h2-live-sensors.onrender.com` | use **your** Render hostname |
| **A** or **ALIAS/ANAME** | `@` | value Render shows | free Render often wants their target; follow Render’s domain screen exactly |

**Remove** these if present:

- Old **A `@` → 160.153.0.67** (GoDaddy shared hosting)
- Any **A `@` → 185.199.x.x** or **CNAME www → *.github.io** (GitHub Pages)

TTL: 1 hour while testing. Wait 5–60 minutes, then open:

- https://novatrixiot.in  
- https://www.novatrixiot.in  

Login with the **ADMIN_** user/password you set on Render.

---

## Option B — Railway

```bash
npm i -g @railway/cli
railway login
railway init
railway up
railway domain
```

Set the same env vars as above. Add custom domain `novatrixiot.in` in Railway, then create the CNAME/A records Railway shows in GoDaddy.

---

## Option C — Docker (any VPS)

```bash
docker build -t h2-live-sensors .
docker run -d --name h2 \
  -p 80:3000 \
  -e JWT_SECRET=long-random \
  -e ADMIN_PASSWORD=your-strong-password \
  -e COOKIE_SECURE=true \
  -e PUBLIC_URL=https://novatrixiot.in \
  -e MQTT_URL=... \
  -e MQTT_USERNAME=... \
  -e MQTT_PASSWORD=... \
  -e DATA_DIR=/data \
  -v h2-data:/data \
  h2-live-sensors
```

Point GoDaddy **A `@`** at the VPS public IP. Put HTTPS in front (Caddy/Nginx/Cloudflare).

---

## Option D — Temporary public link (this PC only)

Keep two terminals open:

```bash
npm start
npm run public
```

You get a `*.loca.lt` URL. This does **not** use `novatrixiot.in` and stops when the PC sleeps.

---

## After go-live checklist

- [ ] Changed `ADMIN_PASSWORD` and `JWT_SECRET`
- [ ] MQTT env vars set on the host
- [ ] `https://novatrixiot.in/api/health` returns `{"ok":true,...}`
- [ ] Login works on the custom domain
- [ ] Old GoDaddy A record `160.153.0.67` removed or updated
