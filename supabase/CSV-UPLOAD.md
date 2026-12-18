# Supabase CSV upload (readings + users)

Use these files with the **exact column names** this app expects.

| File | Table | Purpose |
|------|--------|---------|
| `readings-header-only.csv` | `readings` | Empty template (headers only) |
| `readings.csv` | `readings` | Sample sensor rows |
| `users.csv` | `users` | Admin user row (bcrypt hash) |

## Column format — `readings`

```text
id,topic,device,payload_json,inlet_temp,outlet_temp,outlet_rh,curing_time,compressor_rpm,compressor_status,damper_position,machine_status,total_run_time,mode,total_kwh,received_at,received_ms
```

| Column | Type to pick in Supabase | Notes |
|--------|--------------------------|--------|
| `id` | int8 (identity / primary key) | Can leave blank on insert if auto |
| `topic` | text | e.g. `sensors/h2/demo` |
| `device` | text | e.g. `H2-01` |
| `payload_json` | text | **Required** — full JSON string |
| `inlet_temp` | float8 | nullable |
| `outlet_temp` | float8 | nullable |
| `outlet_rh` | float8 | nullable |
| `curing_time` | float8 | nullable |
| `compressor_rpm` | float8 | nullable |
| `compressor_status` | text | e.g. `running` / `stopped` |
| `damper_position` | float8 | nullable |
| `machine_status` | text | e.g. `ok` — **not** a number |
| `total_run_time` | float8 | nullable |
| `mode` | text | e.g. `auto` / `manual` |
| `total_kwh` | float8 | nullable |
| `received_at` | timestamptz | ISO time, e.g. `2026-12-15T14:07:13.927Z` |
| `received_ms` | int8 | unix ms (optional) |

## Column format — `users`

```text
id,username,password_hash,role,created_at
```

| Column | Type | Notes |
|--------|------|--------|
| `id` | int8 PK | |
| `username` | text unique | |
| `password_hash` | text | bcrypt hash only |
| `role` | text | `admin` or `user` |
| `created_at` | timestamptz | |

## How to upload in Supabase

### Best path (recommended)

1. Open **SQL Editor** → run [`schema.sql`](./schema.sql) first  
   (creates correct types + primary keys + indexes)
2. Table Editor → **readings** → **Insert** → **Import data from CSV**
3. Choose `readings.csv` (or your own file with the same headers)
4. Repeat for **users** with `users.csv` if you need a starter admin  
   (or let the app create admin from `ADMIN_USERNAME` / `ADMIN_PASSWORD` on boot)

### If you create the table from CSV only

Supabase may guess wrong types. After import, fix:

- `machine_status` → **text** (not int)
- `payload_json` → **text** (required)
- `received_at` → **timestamptz**
- Primary key → **`id` only** (not every column)
- Table name must be **`readings`** (not `H2_Sensor`)

## One example CSV row

```csv
id,topic,device,payload_json,inlet_temp,outlet_temp,outlet_rh,curing_time,compressor_rpm,compressor_status,damper_position,machine_status,total_run_time,mode,total_kwh,received_at,received_ms
1,sensors/h2/demo,H2-01,"{""device"":""H2-01"",""inletTemp"":45.2,""outletTemp"":62.8,""outletRh"":18.5,""curingTime"":120,""compressorRpm"":2850,""compressorStatus"":""running"",""damperPosition"":42,""machineStatus"":""ok"",""totalRunTime"":1532.5,""mode"":""auto"",""totalKwh"":8420.3}",45.2,62.8,18.5,120,2850,running,42,ok,1532.5,auto,8420.3,2026-12-15T14:07:13.927Z,1765807633927
```

In CSV, double quotes inside JSON are escaped as `""`.

## Tip

You usually **do not need** to bulk-upload readings. With `DATABASE_URL` set, MQTT messages are inserted by the server automatically. CSV is mainly for a template or a one-time seed.
