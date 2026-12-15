# Make **novatrixiot.in** public (complete path)

This app is a **Node.js** dashboard (login + MQTT + API).  
It must be **public on the internet via Render**, with the **domain on GoDaddy**.

```text
[You] code on PC  →  push →  [GitHub] store code
                              ↓
                         [Render] run npm start  ← public server
                              ↑
[GoDaddy] DNS novatrixiot.in ─┘
```

---

## 1) Code is already public-ready

| Check | Status in this repo |
|-------|---------------------|
| Listens on all interfaces `HOST=0.0.0.0` | Yes (`server/index.js`, `render.yaml`) |
| Trust proxy (HTTPS on Render) | Yes |
| Health URL `/api/health` | Yes |
| Start command `npm start` | Yes |
| `render.yaml` blueprint | Yes |
| `PUBLIC_URL=https://novatrixiot.in` | Yes in blueprint / `.env.example` |
| Secrets not in git (`.env` ignored) | Yes |

Local quick test:

```bash
npm install
npm run deploy-check
```

---

## 2) Push code to GitHub

```bash
npm run git-push
```

Repo: https://github.com/HPTech1331/novatrixiot  

Details: **[GITHUB.md](./GITHUB.md)**

---

## 3) Turn off GitHub Pages (wrong product)

https://github.com/HPTech1331/novatrixiot/settings/pages  

- Remove custom domain `novatrixiot.in`  
- **Unpublish site**

Pages cannot run this server.

---

## 4) Start the public server on Render

1. https://dashboard.render.com → New → Blueprint (or Web Service)  
2. Repo **HPTech1331/novatrixiot**  
3. Set env vars (admin password, JWT, **MQTT_URL / MQTT_USERNAME / MQTT_PASSWORD**, …) — see **[DEPLOY.md](./DEPLOY.md)** and **[MQTT.md](./MQTT.md)**  
4. Deploy until **Live**  
5. Test: `https://YOUR-SERVICE.onrender.com/api/health` — check `mqtt.configured: true` and `mqtt.state: "connected"`  
6. Custom Domains → add `novatrixiot.in` + `www.novatrixiot.in`  
7. Copy DNS targets Render shows  

---

## 5) Fix GoDaddy DNS (your current records)

You currently have:

| Record | Action |
|--------|--------|
| A `@` → `160.153.0.67` | **DELETE** |
| A `@` → `185.199.108.153` | **DELETE** (GitHub Pages) |
| CNAME `www` → `novatrixiot.in.` | **CHANGE** → your `*.onrender.com` |
| NS, SOA, DKIM CNAMEs | **KEEP** |

Full click-by-click: **[GODADDY.md](./GODADDY.md)**

---

## 6) Public URLs after DNS propagates

- https://novatrixiot.in  
- https://www.novatrixiot.in  
- https://novatrixiot.in/api/health → `{"ok":true,...}`  

Login with the **ADMIN_** user/password set on Render (not only local `.env`).

---

## Temporary public link (this PC only — optional)

If Render is not ready yet:

```bash
npm start
npm run public
```

You get a `*.loca.lt` URL. It is public while this PC stays on; it is **not** `novatrixiot.in`.

---

## Done when

1. Render health OK  
2. GoDaddy bad A records gone  
3. `www` points at Render  
4. Browser opens https://novatrixiot.in and login works  
