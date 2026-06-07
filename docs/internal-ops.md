# Internal Ops (do not share externally)

This document contains operational details (routes, headers, and request shapes). Keep it internal.

## Canonical path (Phase 1A)

For **new integrations and handoff**, treat the **Nest API** as the source of truth: JWT auth, `GET /users/me`, `GET /companies/me`, `GET /health`, `GET /ready`, and **`POST /internal/ingestion/events`** with `X-Internal-Key`. Use the repository root **`.env`** and the connection strings documented in [README.md](../README.md) (Supabase Postgres + Upstash Redis; no Docker Compose required).

The **Supabase Edge Functions** section below is **legacy / reference** for deployments that still call `functions/v1/*`. **Source code for those functions is not in this repo** (removed in favor of Nest). Prefer Nest URLs for the Prisma baseline A database.

---

## Edge Functions (legacy)

### 1) Internal ingestion

Function name: `internal-ingestion-events`

- **Method**: `POST`
- **Auth**: `X-Internal-Key: <INTERNAL_INGESTION_KEY>`
- **Behavior**:
  - Writes `ingestion_events` (raw + normalized)
  - Routes:
    - `entityType=LOAD`: dedup upsert via `public.upsert_load_by_dedup(...)` if `dedupKey` is present
    - `entityType=DRIVER_LOCATION`: inserts into `driver_locations`

Canonical event shape:

```json
{
  "companySlug": "demo",
  "sourceSystem": "example",
  "sourceEventId": "evt_123",
  "eventType": "UPSERT",
  "entityType": "LOAD",
  "occurredAt": "2026-03-30T12:00:00Z",
  "dedupKey": "load:demo:ABC123",
  "payload": { "any": "json" }
}
```

Example `curl` (LOAD):

```bash
curl -sS -X POST "$SUPABASE_URL/functions/v1/internal-ingestion-events" \
  -H "Content-Type: application/json" \
  -H "X-Internal-Key: $INTERNAL_INGESTION_KEY" \
  -d '{
    "companySlug": "demo",
    "sourceSystem": "example",
    "sourceEventId": "evt_123",
    "eventType": "UPSERT",
    "entityType": "LOAD",
    "occurredAt": "2026-03-30T12:00:00Z",
    "dedupKey": "load:demo:ABC123",
    "payload": { "externalRef": "ABC123", "status": "NEW" }
  }'
```

Example `curl` (DRIVER_LOCATION):

```bash
curl -sS -X POST "$SUPABASE_URL/functions/v1/internal-ingestion-events" \
  -H "Content-Type: application/json" \
  -H "X-Internal-Key: $INTERNAL_INGESTION_KEY" \
  -d '{
    "companySlug": "demo",
    "sourceSystem": "example",
    "sourceEventId": "evt_456",
    "eventType": "UPSERT",
    "entityType": "DRIVER_LOCATION",
    "occurredAt": "2026-03-30T12:00:00Z",
    "dedupKey": "loc:driver:1:2026-03-30T12:00:00Z",
    "payload": { "driverId": null, "lat": 45.8150, "lng": 15.9819 }
  }'
```

### 2) Health (private)

Function name: `health`

- **Method**: `GET`
- **Auth**: `X-Health-Key: <HEALTH_KEY>`
- **DB check**: minimal query to confirm DB connectivity
- **Response**: `{ success, data, error, meta }`

Example `curl`:

```bash
curl -sS "$SUPABASE_URL/functions/v1/health" \
  -H "X-Health-Key: $HEALTH_KEY"
```

### Keep-alive / cron ping

If you want to reduce the risk of Supabase function inactivity, you can periodically ping:

- `GET /functions/v1/health` with `X-Health-Key`

Use a service such as cron-job.org and configure the interval there.

## Nest API (Phase 1A — preferred)

Base URL is your deployed host (e.g. `http://localhost:3000` in development). Same canonical JSON body as Edge ingestion where applicable.

### Health

- **Method**: `GET`
- **Path**: `/health`
- **Auth**: none
- **Response envelope**: `{ success, data: { ok, db, redis, app }, error, meta }` (HTTP 503 if a dependency is down)

### Readiness

- **Method**: `GET`
- **Path**: `/ready`
- **Auth**: none
- **Response**: same shape as `/health` (dependency check for orchestrators)

### Example `curl` (local Nest)

```bash
BASE=http://localhost:3000

curl -sS -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.local","password":"ChangeMe123!"}'

TOKEN="<paste accessToken from data>"

curl -sS "$BASE/users/me" -H "Authorization: Bearer $TOKEN"
curl -sS "$BASE/ready"

curl -sS -X POST "$BASE/internal/ingestion/events" \
  -H "Content-Type: application/json" \
  -H "X-Internal-Key: $INTERNAL_INGESTION_KEY" \
  -d '{"companySlug":"demo","sourceSystem":"cli","eventType":"UPSERT","entityType":"LOAD","payload":{"externalRef":"X1","status":"NEW"}}'
```

Use the same demo email/password as your `SEED_*` values if you changed them in `.env`.

### Internal ingestion

- **Method**: `POST`
- **Path**: `/internal/ingestion/events`
- **Auth**: `X-Internal-Key: <INTERNAL_INGESTION_KEY>`
- **Body**: same canonical JSON shape as Edge ingestion (see above). `companySlug` must match a row in `companies.slug` (seed uses `demo`).

### Auth

- **Login**: `POST /auth/login` with JSON `{ "email", "password" }` → `{ accessToken, tokenType, expiresIn }` inside the success envelope `data`.
- **Protected**: `GET /users/me`, `GET /companies/me` with `Authorization: Bearer <accessToken>`.

### E2E tests (development)

From the repo root, set `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `INTERNAL_INGESTION_KEY`, and seed-related keys in **`.env`** (repository root). Apply migrations and seed the database (including the admin user from `prisma/seed.ts`), then run:

```bash
npm run api:test:e2e
```

Without `E2E=1`, the Jest e2e suite is skipped so CI without secrets stays green.

