# Database reset (baseline A — Prisma on Supabase)

Before the first `prisma migrate deploy` on a Supabase project that previously used a **non-Prisma** SQL or Edge path, the `public` schema must be empty (or use a **new** Supabase project).

## Warning

This **destroys all tables** in `public`. Do **not** run on production without a backup and explicit approval.

## Option 1: New Supabase project

Create a new project in the Supabase dashboard and set **`DATABASE_URL`** (transaction pooler) and **`DIRECT_URL`** (direct connection) in the **repository root** `.env`, per `.env.example`.

## Option 2: Reset `public` on an existing project

In **SQL Editor** (as a user with sufficient privileges), run:

```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO public;
```

Then apply Prisma migrations from the repo:

```bash
cd api
npx prisma migrate deploy
npx prisma db seed
```

Use the **direct** Postgres connection string (not the transaction pooler) if `migrate deploy` fails with pooling-related errors.

## After reset

- Legacy Edge functions and old Supabase CLI migrations are **not** part of this repository anymore; this path is **Prisma + Nest only**.
- Set `INTERNAL_INGESTION_KEY`, `JWT_ACCESS_SECRET`, `REDIS_URL` (Upstash), and seed-related variables per the root `.env.example`.

## Row-level security (Prisma migration)

Later migrations enable **PostgreSQL row-level security** on tenant tables. The migration role that owns the tables (typically the Supabase `postgres` user used by `DIRECT_URL`) **bypasses** RLS unless `FORCE ROW LEVEL SECURITY` is set, so the Nest + Prisma app keeps working. Stricter per-role policies can be added when introducing non-owner DB roles.

## Operator checklist (baseline A — plan)

1. Confirm `DATABASE_URL` / `DIRECT_URL` point to the intended Supabase project (**not** production unless explicitly approved).
2. Reset `public` (this doc) or use a **new** project.
3. `npm run api:prisma:generate` then `npm run api:prisma:migrate` then `npm run api:prisma:seed`.
4. `npm run api:dev` and hit `GET /health` and `GET /ready`.
