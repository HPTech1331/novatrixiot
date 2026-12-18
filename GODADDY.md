# GoDaddy DNS for **novatrixiot.in** (make the site public)

Your domain stays on **GoDaddy**.  
Your **app** must run on **Render** (Node).  
GitHub only stores code — **not** the live website.

---

## Your current DNS (from GoDaddy screenshot)

| # | Type | Name | Data | Action |
|---|------|------|------|--------|
| 1 | **A** | `@` | `160.153.0.67` | **DELETE** — old GoDaddy hosting (cannot run Node) |
| 2 | **A** | `@` | `185.199.108.153` | **DELETE** — GitHub Pages (wrong host for this app) |
| 3 | **NS** | `@` | `ns53.domaincontrol.com.` | **KEEP** |
| 4 | **NS** | `@` | `ns54.domaincontrol.com.` | **KEEP** |
| 5 | **CNAME** | `secureserver1._domainkey` | `s1.dkim…onsecureserver.net.` | **KEEP** (email) |
| 6 | **CNAME** | `secureserver2._domainkey` | `s2.dkim…onsecureserver.net.` | **KEEP** (email) |
| 7 | **CNAME** | `www` | `novatrixiot.in.` | **CHANGE** after Render (see below) |
| 8 | **SOA** | `@` | Primary nameserver… | **KEEP** (system) |

Right now the domain still aims at **old hosting + GitHub Pages**. That is why the site is not your live Node dashboard.

---

## Goal (public site)

```text
Visitor → novatrixiot.in (GoDaddy DNS)
                ↓
         Render Web Service  ← runs npm start (this app)
                ↓
         GitHub repo code only
```

---

## Step 0 — GitHub Pages off

1. https://github.com/HPTech1331/novatrixiot/settings/pages  
2. Custom domain → **Remove** `novatrixiot.in`  
3. **Unpublish site**

Do **not** add more GitHub Pages A records (`185.199.x.x`).

---

## Step 1 — Deploy the app on Render (required before DNS works)

1. Push this project to https://github.com/HPTech1331/novatrixiot  
2. Open https://dashboard.render.com → **New** → **Blueprint** or **Web Service**  
3. Connect **HPTech1331/novatrixiot**  
4. Confirm:
   - Build: `npm install --omit=dev`
   - Start: `npm start`
   - Health: `/api/health`
5. Environment variables (Render dashboard):

| Key | Value |
|-----|--------|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `PUBLIC_URL` | `https://novatrixiot.in` |
| `COOKIE_SECURE` | `true` |
| `JWT_SECRET` | long random string |
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | your strong password |
| `MQTT_URL` | `wss://a14e3e2c25c846ec83851762997cbf7f.s1.eu.hivemq.cloud:8884/mqtt` |
| `MQTT_USERNAME` | `HQ` |
| `MQTT_PASSWORD` | your HiveMQ password (Render UI only) |
| `MQTT_TOPIC` | `sensors/h2/demo` |
| `DATA_DIR` | `/opt/render/project/src/data` |

6. Wait until status is **Live**  
7. Open the Render URL, e.g. `https://h2-live-sensors.onrender.com/api/health`  
   Expect: `{"ok":true,...}`  
8. **Settings → Custom Domains** → add:
   - `novatrixiot.in`
   - `www.novatrixiot.in`  
9. Copy the **exact DNS values Render shows** (hostname / A targets).

Use **your** real Render hostname everywhere below (example only):

```text
h2-live-sensors.onrender.com
```

---

## Step 2 — Edit GoDaddy DNS (exact clicks)

GoDaddy → **My Products** → **Domains** → **novatrixiot.in** → **DNS** / **Manage DNS**

### A) DELETE these two rows

| Type | Name | Data |
|------|------|------|
| A | `@` | `160.153.0.67` |
| A | `@` | `185.199.108.153` |

(Trash icon on each row → confirm.)

### B) KEEP these (do not touch)

- Both **NS** rows  
- Both **secureserver…_domainkey** CNAME rows (email)  
- **SOA**

### C) UPDATE `www`

Edit the existing **CNAME** row:

| Field | Set to |
|-------|--------|
| Type | CNAME |
| Name | `www` |
| Data / Value | `h2-live-sensors.onrender.com` ← **your** Render host (no `https://`) |
| TTL | 600 seconds or 1 Hour |

(If Render’s screen shows a different CNAME target, use **that**.)

### D) ADD root domain `@` (novatrixiot.in)

Render’s Custom Domain page tells you which option they need. Pick one:

**Option D1 — Render gives A record IP(s)**  
Add **A** record(s):

| Type | Name | Data |
|------|------|------|
| A | `@` | *(IP from Render)* |

**Option D2 — Render wants ALIAS/ANAME / CNAME flattening**  
Add what Render lists for `@`.

**Option D3 — GoDaddy won’t allow CNAME on `@` (common)**  
1. Only CNAME `www` → your `.onrender.com` (step C)  
2. GoDaddy → **Forwarding** / **Domain Forwarding**:  
   - Forward `novatrixiot.in` → `https://www.novatrixiot.in`  
   - Type: **Permanent (301)**  
   - **Forward only** (masking OFF)

### E) Save · wait 5–60 minutes

---

## Step 3 — What DNS should look like when done

Example (your Render host will differ):

| Type | Name | Data | Notes |
|------|------|------|--------|
| NS | `@` | ns53.domaincontrol.com. | keep |
| NS | `@` | ns54.domaincontrol.com. | keep |
| CNAME | `www` | `h2-live-sensors.onrender.com` | **public site** |
| A or ALIAS | `@` | *(from Render)* **or** domain forward → www | **public site** |
| CNAME | secureserver1._domainkey | … | keep email |
| CNAME | secureserver2._domainkey | … | keep email |
| SOA | `@` | … | keep |

**Gone forever for this app:**

- `160.153.0.67`  
- `185.199.108.153` (and any other `185.199.x.x`)  
- `*.github.io` CNAMEs  

---

## Step 4 — Verify public site

| URL | Expect |
|-----|--------|
| `https://YOUR.onrender.com/api/health` | `{"ok":true,...}` first |
| `https://www.novatrixiot.in/api/health` | same after DNS |
| `https://novatrixiot.in/api/health` | same (or redirects to www) |
| `https://novatrixiot.in/` | login page |
| Login | admin + password you set on Render |

Optional DNS check: https://www.whatsmydns.net/#CNAME/www.novatrixiot.in  

---

## Do not use (GitHub Pages DNS)

Never add these for this Node app:

| Type | Name | Data |
|------|------|------|
| A | `@` | 185.199.108.153 |
| A | `@` | 185.199.109.153 |
| A | `@` | 185.199.110.153 |
| A | `@` | 185.199.111.153 |
| CNAME | `www` | HPTech1331.github.io |

---

## Checklist — site is public

- [ ] GitHub Pages unpublished; custom domain removed  
- [ ] Code on GitHub `HPTech1331/novatrixiot`  
- [ ] Render service **Live**; `/api/health` OK on `.onrender.com`  
- [ ] Render custom domains: `novatrixiot.in` + `www`  
- [ ] GoDaddy: deleted `160.153.0.67` and `185.199.108.153`  
- [ ] GoDaddy: `www` CNAME → Render hostname  
- [ ] GoDaddy: `@` per Render **or** forward `@` → `https://www.novatrixiot.in`  
- [ ] HTTPS login works on the domain  

More: **[DEPLOY.md](./DEPLOY.md)** · **[GITHUB.md](./GITHUB.md)** · **[README.md](./README.md)**
