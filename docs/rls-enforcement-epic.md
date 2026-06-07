# EPIC: Postgres RLS enforcement (Implementation Spec §3)

This document outlines how to move from **application-layer** tenant isolation (JWT, guards, filtered queries) to **database-enforced** row-level isolation by `company_id`, as described in the Implementation Spec (“shared database, row level isolation po companyId”).

It is **not** implemented in Phase 1A. Execute only after explicit approval, staging validation, and a connection/pooling strategy.

## Current state (baseline)

- RLS is **enabled** on tenant tables (see Prisma migration `20260405103000_enable_row_level_security`).
- **No** tenant-scoping **policies** are applied for the Prisma connection model.
- The database role used by typical Prisma + Supabase setups often **bypasses** RLS as table owner.
- Effective isolation today: **Nest** + [`docs/tenant-isolation.md`](tenant-isolation.md).

## Target state

- Application connects as a **non-owner** role (e.g. `optilium_app`) that is **subject to** RLS.
- Each request (or transaction) sets a **session / transaction GUC**, e.g. `optilium.company_id`, before queries run.
- **Policies** on tenant tables, e.g. `company_id = current_setting('optilium.company_id', true)::uuid` (exact cast and null handling TBD).
- **Internal ingestion** resolves `companySlug` → `company_id`, then runs writes inside a context where the GUC matches that company (or uses a dedicated service role path documented separately).

## Work packages

1. **Database role and grants**  
   - Create role `optilium_app` (name TBD).  
   - Grant `USAGE` on schema, `SELECT/INSERT/UPDATE/DELETE` on required tables, `USAGE` on sequences as needed.  
   - Do **not** grant `BYPASSRLS`.

2. **Migrations**  
   - `CREATE POLICY` per table (or consolidated patterns) for `SELECT`, `INSERT`, `UPDATE`, `DELETE` as required.  
   - Consider `FORCE ROW LEVEL SECURITY` only where bypass by table owner must be prevented (usually not needed if the app never connects as owner).  
   - Test on a **clone** of staging; validate Prisma migrate still runs (often via `DIRECT_URL` as migration role).

3. **Application connection**  
   - New `DATABASE_URL` (or separate env) using `optilium_app` credentials.  
   - Supabase: confirm pooler vs direct compatibility with `SET LOCAL` semantics.

4. **Request-scoped GUC**  
   - Option A: middleware + Prisma `$transaction` wrapper that runs `SET LOCAL optilium.company_id = $1` then executes the handler.  
   - Option B: Prisma middleware / extension (if feasible) — evaluate transaction boundaries carefully.  
   - **Super admin** / cross-tenant jobs: explicit separate code path or role (documented), not default HTTP path.

5. **Ingestion path**  
   - After resolving company from `companySlug`, set GUC to that `company_id` for the transaction that writes `ingestion_events` and domain rows (or use a controlled definer function — prefer one consistent pattern).

6. **Rollout**  
   - Feature flag or dual-run period: compare query results with and without RLS for the same JWT.  
   - Monitoring for `42501` / policy violations.

## Risks

- **Connection pooling:** PgBouncer transaction vs session mode may affect whether `SET` persists for the right requests.  
- **Migrations and seeds:** may still require elevated role via `DIRECT_URL`; keep migration role separate from runtime role.  
- **Complexity:** any missed policy or GUC leak becomes a security bug — budget for security review.

## References

- [tenant-isolation.md](tenant-isolation.md) — current layers and §3 checklist.  
- Prisma migration enabling RLS: `api/prisma/migrations/20260405103000_enable_row_level_security/migration.sql`.
