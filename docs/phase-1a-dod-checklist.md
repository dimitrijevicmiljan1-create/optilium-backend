# Phase 1A — Definition of Done checklist (Implementation Spec §11)

Use this document to verify the backend matches **Implementation Spec §11** after setup. All user-facing strings in runbooks stay in **English**.

**Prerequisites:** repository root `.env` with `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `INTERNAL_INGESTION_KEY`, and seed credentials; migrations applied and seed run (`npm run api:prisma:migrate`, `npm run api:prisma:seed`). API running (`npm run api:dev`). Replace `BASE` and tokens as needed. In development, OpenAPI UI is at `http://localhost:3000/docs` (see `ENABLE_SWAGGER` in `.env.example`).

| §11 requirement | How to verify |
|-------------------|---------------|
| Backend starts locally with one command flow (no manual patching) | From repo root: `npm install`, `cp .env.example .env` (fill values), `npm run api:prisma:generate`, `npm run api:prisma:migrate`, `npm run api:prisma:seed`, `npm run api:dev` — process listens without crash. |
| `prisma migrate` and `prisma seed` succeed | `cd api && npx prisma migrate deploy` (or `npm run api:prisma:migrate` from root) and `npm run api:prisma:seed` — exit code 0. |
| Demo admin can log in and receive a valid token | `curl -sS -X POST "$BASE/auth/login" -H "Content-Type: application/json" -d '{"email":"<SEED_ADMIN_EMAIL>","password":"<SEED_ADMIN_PASSWORD>"}'` — `success: true`, non-empty `data.accessToken`. |
| `GET /users/me` returns correct `companyId` and `role` | After login: `curl -sS "$BASE/users/me" -H "Authorization: Bearer $TOKEN"` — `data.companyId` and `data.role` match seeded user. |
| `GET /companies/me` returns tenant for the token user | `curl -sS "$BASE/companies/me" -H "Authorization: Bearer $TOKEN"` — `data.slug` matches demo company (e.g. `demo`). |
| `GET /health` shows app, Postgres, and Redis available | `curl -sS "$BASE/health"` — HTTP 200, envelope `success: true`, dependency fields indicate DB and Redis up (exact shape per `HealthService`). |
| No protected endpoint reads tenant identity from request body | Code review: protected controllers use JWT + guards; `companyId` not read from body for authz. Grep for risky patterns in `api/src/modules`. |
| `POST /internal/ingestion/events` accepts a valid test event and persists `rawPayload` and `normalizedPayload` | See curl in [README.md](../README.md) or [docs/postman/optilium-phase-1a-nest.json](postman/optilium-phase-1a-nest.json). Inspect row in `ingestion_events` (Prisma Studio or SQL) — both JSON columns populated. |
| At least one LOAD and one DRIVER_LOCATION event route without runtime error | Send two requests: `entityType: "LOAD"` and `entityType: "DRIVER_LOCATION"` with valid `companySlug` and payloads — HTTP 2xx, `success: true` in envelope. |
| Repeated same LOAD event with same `dedupKey` does not create a duplicate load row | Post same LOAD ingestion twice with identical `dedupKey` — `loads` table has one row for that `(company_id, dedup_key)` (partial unique + upsert logic). |
| README has clear setup, test steps, and example curl for ingestion | [README.md](../README.md) — Nest section includes commands and ingestion curl. |
| Default demo credentials listed | [README.md](../README.md) references `.env.example` / `SEED_*`; [.env.example](../.env.example) contains `SEED_ADMIN_*` and dispatchers. |
| Example JSON / proof of routing (Postman or curl) | [docs/postman/optilium-phase-1a-nest.json](postman/optilium-phase-1a-nest.json) and README curl block. |

**Automated coverage:** Run `npm run api:test` and, with full env and DB, `npm run api:test:e2e` from repo root (`E2E=1`).

---

## Product decisions (PDF surface)

### `GET /ready`

Aligned with the spec’s opening goal (health **and** readiness). Treated as operational, alongside `/health`.

---

## Module footprint vs Implementation Spec Korak 2

**Implementation Spec Korak 2** lists AppModule, ConfigModule, DatabaseModule, HealthModule, IngestionModule (plus auth/users/companies from scope).

**Strict mode:** Queue/scheduler/events/tenants-controller code paths are not part of the loaded app to keep the footprint aligned with the spec’s step-by-step foundation.
