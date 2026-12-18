# Supabase free Postgres (recommended cloud DB)

This app still works with the **free local file DB** (`data/h2-db.json`).  
When you set a Postgres URL, it switches to **Supabase / any Postgres** automatically.

```text
MQTT → Node server → Supabase Postgres (users + readings)
                  ↘ live dashboard (SSE)
```

## 1) Create a free Supabase project

1. Open [https://supabase.com](https://supabase.com) and sign in  
2. **New project** → pick a name, region, and DB password (save the password)  
3. Wait until the project is **Ready**

## 2) Copy the database connection string

1. Supabase → **Project Settings** → **Database**  
2. Under **Connection string** choose **URI**  
3. **For Render / most cloud hosts: use Session pooler (IPv4)** — not the direct `db.*.supabase.co` host  
4. Replace `[YOUR-PASSWORD]` with the real DB password  

### Render fix (ENETUNREACH / IPv6)

Render free **cannot** reach Supabase’s direct host when it is **IPv6-only**.  
That shows up in logs as:

```text
[server] failed to start: connect ENETUNREACH 2406:…:5432
```

**Fix:** In Supabase → Database → Connection string:

| Mode | When to use |
|------|-------------|
| **Session pooler** (host like `aws-0-….pooler.supabase.com`) | **Required on Render** |
| Direct `db.xxxx.supabase.co:5432` | Local PC only (if your network has IPv6) |

Example **Session pooler** shape (password redacted):

```text
postgresql://postgres.YOUR_PROJECT_REF:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
```

Transaction pooler (port **6543**) can also work. If login/inserts act odd, prefer **Session** mode on **5432**.

## 3) Create tables (optional manual step)

The server runs migrations on boot when `DB_AUTO_MIGRATE` is not `false`.

Or run SQL yourself:

1. Supabase → **SQL Editor** → New query  
2. Paste contents of [`supabase/schema.sql`](./supabase/schema.sql)  
3. **Run**

Tables:

- `users` — login accounts (bcrypt hashes)  
- `readings` — MQTT / replay history  

Prisma models for the same tables live in [`prisma/schema.prisma`](./prisma/schema.prisma) (optional Studio/migrate tooling). The live server still uses the built-in `pg` driver.

```bash
npm run prisma:generate
npm run prisma:studio
```

If `DATABASE_URL` is a pooler URL, set `DIRECT_URL` to the direct `db.*.supabase.co` URI for migrate/introspect.

## 4) Local `.env`

```env
# Use ONE of these (same value is fine)
DATABASE_URL=postgresql://postgres.YOUR_REF:YOUR_PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres
# SUPABASE_DB_URL=postgresql://...

# Optional
DB_AUTO_MIGRATE=true
# DB_SSL=true
# DB_POOL_MAX=5
# DB_REQUIRED=true   # fail hard if Postgres is down (default: fall back to file DB)
```

Then:

```bash
npm install
npm start
```

Console should show something like:

```text
[db] postgres → aws-0-….pooler.supabase.com:5432/postgres
```

Health check:

```text
GET /api/health → "db": { "driver": "postgres", "ready": true, ... }
```

If `DATABASE_URL` is **unset**, the app keeps using the file DB.

If Postgres is set but unreachable, the app **falls back to the file DB** so the site still boots (unless `DB_REQUIRED=true`).

## 5) Render (live site)

Local `.env` is **not** uploaded. In Render → your service → **Environment**:

| Key | Value |
|-----|--------|
| `DATABASE_URL` | **Session pooler** URI (not `db.*.supabase.co`) |
| `DB_AUTO_MIGRATE` | `true` (default) |
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | your strong password |
| `JWT_SECRET` | long random string |

**Save** → **Manual Deploy**.

After deploy, open:

`https://YOUR.onrender.com/api/health`

Expect `"db":{"driver":"postgres","ready":true,...}`.

Login still uses `ADMIN_*` — on first boot the server creates/syncs the admin row **inside Supabase**.

## 6) Security notes

- Never commit `.env` or paste the DB password into GitHub  
- Browser never talks to Supabase — only your Node server does  
- Prefer the **server connection string**, not the anon public API key  
- Rotate the DB password if it leaks  

## 7) Switch back to file DB

Remove / blank `DATABASE_URL` and `SUPABASE_DB_URL`, restart:

```text
[db] file → .../data/h2-db.json
```

## 8) Troubleshooting

| Symptom | Fix |
|---------|-----|
| `ENETUNREACH` / IPv6 address in logs | Use **Session pooler** URI on Render (see §2) |
| `password authentication failed` | Wrong DB password in URI; reset in Supabase settings. Pooler user is often `postgres.<project-ref>` |
| `SSL required` | Keep default SSL (on for Supabase). Do not set `DB_SSL=false` |
| `pg` module missing | Run `npm install` (package includes `pg`) |
| Tables missing | Run `supabase/schema.sql` or set `DB_AUTO_MIGRATE=true` |
| Render still on file DB | `DATABASE_URL` missing, wrong, or still on direct IPv6 host — check logs for fallback message |
| Project paused | Free Supabase pauses after inactivity — open the Supabase dashboard to wake it |
| Pooler odd errors | Prefer Session mode port **5432** over Transaction **6543** |

Full deploy context: **[DEPLOY.md](./DEPLOY.md)** · schema: **[supabase/schema.sql](./supabase/schema.sql)**
