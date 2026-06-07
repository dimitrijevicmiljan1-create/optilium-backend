# Tenant isolation (Phase 1A)

This document describes how tenant boundaries are enforced today and how they relate to Postgres row-level security (RLS). It is written for operators and engineers aligning the Nest API with the implementation spec.

## Implementation Spec §3 — checklist (shared DB, row-level isolation by `companyId`)

| Requirement (PDF intent) | Current state | Notes |
|--------------------------|---------------|--------|
| Tenant data separated per company | **Yes (app layer)** | JWT + `TenantGuard` + queries scoped by `companyId` from token |
| Row-level isolation in Postgres | **Partial** | RLS is **enabled** on tenant tables; **no tenant-scoping policies** wired for the Prisma connection model |
| DB role subject to RLS | **Typically no** | Pooler connections often use a role that **bypasses** RLS as table owner |
| Session / GUC tenant context | **Not used** | Future: e.g. `SET optilium.company_id` per transaction if using a dedicated app role |

**Conclusion:** Phase 1A meets the **spirit** of §3 for API behavior through the application layer. **Strict** DB-enforced isolation matching the PDF wording is a **follow-up project** (dedicated DB user, policies, pooling strategy).

Until that EPIC is delivered ([rls-enforcement-epic.md](rls-enforcement-epic.md)), **compliance with Implementation Spec §3 for data access** is met **only via the application layer** (JWT, guards, and tenant-scoped queries), not via enforceable Postgres policies on the current connection role.

## 1. Application layer (primary today)

- **JWT** carries `userId`, `companyId`, and `role` after login.
- **`TenantGuard`** runs on protected routes after JWT validation. Users without a company context receive **403**, except **`SUPER_ADMIN`** without `companyId`, which is allowed by design.
- **Queries and services** scope data by `companyId` from the authenticated context (not from arbitrary client-supplied tenant fields in the body for privileged operations).

This layer is the effective isolation mechanism for the Phase 1A API.

## 2. Postgres RLS (preparation)

- A migration enables **RLS** on relevant tables as groundwork for stricter database enforcement.
- **Policies keyed to `company_id` via session settings** (for example `current_setting('optilium.company_id')::uuid`) are **not** fully wired for the Prisma pooler connection model in this phase.
- The **`postgres`** (or superuser-style) database role used by typical Prisma setups often **bypasses** RLS unless forced otherwise; treating RLS as “on” in the catalog alone does not replace application checks for that connection class.

## 3. Future hardening (when connection strategy is fixed)

See [rls-enforcement-epic.md](rls-enforcement-epic.md) for a full breakdown. In short, a follow-up project may:

1. Use a **dedicated application role** (for example `optilium_app`) that does not bypass RLS.
2. Set **`optilium.company_id`** (or equivalent) per request/transaction and add policies such as `company_id = current_setting('optilium.company_id')::uuid`.
3. Optionally use **`FORCE ROW LEVEL SECURITY`** on selected tables once semantics and pooling are agreed.

Until then, rely on **JWT + guards + explicit `companyId` filters** in the Nest layer.

## 4. Membership vs `User.companyId`

The kickoff mentions a **Membership** concept. For the current MVP, that is **intentionally modeled as a single `companyId` on `User` plus a role enum**, rather than a separate membership table. Introduce a richer membership model when a user must belong to **multiple tenants** with distinct roles.
