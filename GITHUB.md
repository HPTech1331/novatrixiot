# Connect this PC folder → GitHub (`HPTech1331/novatrixiot`)

Your app code lives here:

`c:\Users\HP\OneDrive\Desktop\OneDrive\Project\H2Technology\H2Server\testsite`

GitHub repo:

**https://github.com/HPTech1331/novatrixiot**

---

## Do **not** use GitHub Pages for this app

The page  
https://github.com/HPTech1331/novatrixiot/settings/pages  
is for **static** sites only.

This project is a **Node.js server** (login, MQTT, API, live stream).  
GitHub Pages **cannot** run it.

That is why you saw:

- **DNS check unsuccessful**
- **NotServedByPagesError**

### What to do on that Pages settings page

1. Open https://github.com/HPTech1331/novatrixiot/settings/pages  
2. Under **Custom domain**, click **Remove** for `novatrixiot.in`  
3. Set source to **None** (disable Pages), or leave Pages unused  

Point `novatrixiot.in` at **Render** (or Railway) instead — see **[DEPLOY.md](./DEPLOY.md)**.  
GoDaddy DNS click-by-click (what to add / what **not** to add): **[GODADDY.md](./GODADDY.md)**.

---

## Push this folder to GitHub (one-time setup)

Open **Terminal** in VS Code (`Ctrl+`` `) in this project folder, then run:

### 1) Init git (only if not already a repo)

```bash
git init
git branch -M main
```

### 2) Link your GitHub repo

```bash
git remote remove origin
git remote add origin https://github.com/HPTech1331/novatrixiot.git
```

(If `remote remove` says no such remote, ignore it and run only `git remote add`.)

### 3) Commit and push

```bash
git add .
git status
git commit -m "Deploy H2 Live Sensors from local testsite"
git push -u origin main
```

If GitHub already has commits (README, /docs, Pages files), use:

```bash
git pull origin main --allow-unrelated-histories
git push -u origin main
```

Or force only if you **intend to replace** everything on GitHub (careful):

```bash
git push -u origin main --force
```

### 4) Confirm

Open: https://github.com/HPTech1331/novatrixiot  

You should see `server/`, `package.json`, `render.yaml`, etc.

**Never commit `.env`** — it is gitignored on purpose.

---

## Everyday edits (after setup)

1. Change files in VS Code  
2. Terminal:

```bash
git add .
git commit -m "Short description of change"
git push
```

GitHub updates after `git push`.

---

## After code is on GitHub → go live on novatrixiot.in

1. [Render](https://dashboard.render.com) → New → Blueprint or Web Service  
2. Connect repo **HPTech1331/novatrixiot**  
3. Set env vars (MQTT, admin password, `JWT_SECRET`, …)  
4. Render → Custom Domains → add `novatrixiot.in` + `www`  
5. Fix **GoDaddy DNS** to Render’s records (not GitHub Pages IPs)  

Full checklist: **[DEPLOY.md](./DEPLOY.md)**  
GoDaddy click-by-click (what to add / remove): **[GODADDY.md](./GODADDY.md)**
