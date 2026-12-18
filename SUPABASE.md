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
3. Prefer **Session mode** (port **5432**) for this Node app  
   - Transaction pooler (6543) can also work; if login/inserts fail, use session/direct 5432  
4. Replace `[YOUR-PASSWORD]` with the real DB password  
5. Example shape:

```text
postgresql://postgres.xxxx:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
```

or direct:

```text
postgresql://postgres:YOUR_PASSWORD@db.xxxx.supabase.co:5432/postgres
```

## 3) Create tables (optional manual step)

The server runs migrations on boot when `DB_AUTO_MIGRATE` is not `false`.

Or run SQL yourself:

1. Supabase → **SQL Editor** → New query  
2. Paste contents of [`supabase/schema.sql`](./supabase/schema.sql)  
3. **Run**

Tables:

- `users` — login accounts (bcrypt hashes)  
- `readings` — MQTT / replay history  

## 4) Local `.env`

```env
# Use ONE of these (same value is fine)
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@db.xxxx.supabase.co:5432/postgres
# SUPABASE_DB_URL=postgresql://...

# Optional
DB_AUTO_MIGRATE=true
# DB_SSL=true
# DB_POOL_MAX=5
```

Then:

```bash
npm install
npm start
```

Console should show:

```text
[db] postgres → db.xxxx.supabase.co:5432/postgres
```

Health check:

```text
GET /api/health → "db": { "driver": "postgres", "ready": true, ... }
```

If `DATABASE_URL` is **unset**, the app keeps using the file DB.

## 5) Render (live site)

Local `.env` is **not** uploaded. In Render → your service → **Environment**:

| Key | Value |
|-----|--------|
| `DATABASE_URL` | your Supabase URI (with real password) |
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
| `password authentication failed` | Wrong DB password in URI; reset in Supabase settings |
| `SSL required` | Keep default SSL (on for Supabase). Do not set `DB_SSL=false` |
| `pg` module missing | Run `npm install` (package includes `pg`) |
| Tables missing | Run `supabase/schema.sql` or set `DB_AUTO_MIGRATE=true` |
| Render still on file DB | `DATABASE_URL` not set on Render, or forgot Manual Deploy |
| Pooler odd errors | Use session/direct port **5432** URI instead of 6543 |

Full deploy context: **[DEPLOY.md](./DEPLOY.md)** · schema: **[supabase/schema.sql](./supabase/schema.sql)**
