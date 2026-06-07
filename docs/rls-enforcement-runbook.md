# RLS enforcement runbook (Phase 1A strict)

This runbook enables **database-enforced** tenant isolation (Implementation Spec §3) for the Nest + Prisma stack **without Docker** (Supabase Postgres + Upstash Redis).

## Summary

We enforce tenant isolation by `company_id` using:

- **RLS policies** on tenant tables (migration `20260407120000_rls_enforcement_strict`)
- A per-transaction setting: `SET LOCAL optilium.company_id = '<uuid>'`
- A **runtime database role** (recommended: `optilium_app`) that is **subject to** RLS (no bypass)

Migrations still run via **`DIRECT_URL`** (owner/migration role). Runtime queries use **`DATABASE_URL`** (app role).

## 0) Prerequisites

- Supabase project
- Connection strings for:
  - `DIRECT_URL`: direct connection (DDL/migrations)
  - `DATABASE_URL`: pooler connection (runtime)
- You can run SQL in Supabase Dashboard **SQL Editor**

## 1) Apply Prisma migrations

From repo root:

```bash
npm run api:prisma:migrate
```

This should apply:

- `20260106140000_init_pdf_schema`
- `20260405103000_enable_row_level_security`
- `20260407120000_rls_enforcement_strict`

## 2) Create runtime role (Supabase SQL Editor)

In Supabase Dashboard → SQL Editor, run:

```sql
-- 1) Create role (choose a strong password and store it securely)
create role optilium_app login password 'REPLACE_WITH_STRONG_PASSWORD' nosuperuser nocreatedb nocreaterole inherit;

-- 2) Allow schema usage
grant usage on schema public to optilium_app;

-- 3) Table privileges (Phase 1A tenant tables)
grant select, insert, update, delete on
  public.companies,
  public.users,
  public.drivers,
  public.trucks,
  public.loads,
  public.trips,
  public.conversations,
  public.messages,
  public.documents,
  public.driver_locations,
  public.eld_snapshots,
  public.ingestion_events
to optilium_app;

-- 4) Function execute privileges (helpers used by the API)
grant execute on function public.resolve_company_id_by_slug(text) to optilium_app;
grant execute on function public.get_user_for_login(text) to optilium_app;
grant execute on function public.upsert_load_by_dedup(uuid, text, jsonb, text, text, text, text) to optilium_app;
```

Notes:

- The role name can differ; if you change it, update `DATABASE_URL` accordingly.
- Do not grant `BYPASSRLS`.

## 3) Update `.env` for runtime

Set `DATABASE_URL` to use the runtime role (pooler URL), e.g.:

```text
DATABASE_URL=postgresql://optilium_app:YOUR_PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://postgres:YOUR_PASSWORD@db.YOUR_PROJECT_REF.supabase.co:5432/postgres
```

## 4) Verify tenant isolation

### App-layer checks

- Login, call `/users/me` and `/companies/me` (see `README.md`).

### DB-layer checks (RLS proof)

RLS proof is easiest with two companies and two users:

1. Create a second company + user (seed or manual).
2. Ensure API sets `SET LOCAL optilium.company_id` per request.
3. Confirm that requests under tenant A cannot read tenant B rows even if a query is wrong.

## 5) Rollback plan

If the runtime breaks after switching `DATABASE_URL`:

1. Revert `DATABASE_URL` to the previous role (often `postgres` / migration role) to restore behavior.
2. Disable policies if needed:

```sql
alter table public.loads disable row level security;
-- repeat for other tables if absolutely necessary
```

Prefer rollback via environment first, and only change RLS flags as a last resort.

