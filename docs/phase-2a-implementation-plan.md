# Optilium — Phase 2A Implementation Plan
## Fake ELD Runtime and Driver Telemetry Engine

> This plan is based on **Optilium Backend Implementation Spec — Phase 2A** (“Fake ELD Runtime i Driver Telemetry Engine”) and a quick check of the current repository state (Phase 1A foundation + ingestion skeleton).

---

## Goal and hard constraints (from the spec)

### Goal

Build a **Fake ELD runtime layer** that:

- Simulates driver movement along deterministic scenario legs (no random teleports)
- Calculates location, speed, remaining miles, ETA on each tick
- Maintains simplified but stable **HOS / duty status** values suitable for MVP UI
- Emits at least two canonical telemetry events through the **existing ingestion contract**:
  - `DRIVER_LOCATION`
  - `ELD_SNAPSHOT`

### Hard constraints

- **No direct DB writes** from Fake ELD into `DriverLocation` / `EldSnapshot`
- **No self-HTTP calls** into the ingestion endpoint
- Runtime state must be **persisted** (new `FakeEldRuntimeState` model), not in-memory
- Tick scheduler: **every 30 seconds**
- Tick locking: **Redis lock** key `fake_eld:tick_lock` with **TTL 25s**

---

## Current repo state (what we have vs what Phase 2A needs)

### What already exists (Phase 1A)

- NestJS API app structure (`api/`), auth, tenants and RLS transaction patterns
- Ingestion endpoint and ingestion pipeline service (`IngestionService`)
- Ingestion entity router supports `LOAD` and `DRIVER_LOCATION`
- Redis is available in the project (health/probe uses `ioredis`)

### What is missing / must be built for Phase 2A

- **`IngestionModule` must export `IngestionService`** so `FakeEldModule` can inject it and call `handleEvent(dto)` directly (no new gateway class; the controller already delegates to the same method)
- Prisma expansions and new models/enums (telemetry + runtime state)
- `ELD_SNAPSHOT` wired end-to-end: **DTO validation early** (same batch as schema work), then router + processors
- Proper telemetry processors that:
  - Maintain history
  - Enforce exactly one `isCurrent = true` per driver
  - Update Trip ETA and Driver current duty status
- `@nestjs/schedule` integration for the 30s tick
- `FakeEldModule` with orchestrator, bootstrap, simulator, HOS calculator, emitter, and internal control endpoints
- Demo city + driver scenario catalogs (≥8 drivers with required states)

---

## Target architecture (Phase 2A)

```mermaid
flowchart LR
  subgraph tick [TickLoop]
    Scheduler[NestSchedule_30s]
    Lock[RedisLock_fake_eld:tick_lock]
    Orchestrator[FakeEldRuntimeOrchestrator]
    Simulator[TelemetrySimulator]
    Hos[HosCalculator]
    Emitter[FakeEldIngestionEmitter]
  end

  subgraph ingestion [CanonicalIngestionPipeline]
    Service[IngestionService]
    Router[IngestionEntityRouterService]
    LocProc[DriverLocationProcessor]
    SnapProc[EldSnapshotProcessor]
  end

  DB[(Postgres_RLS)]

  Scheduler --> Lock --> Orchestrator
  Orchestrator --> Simulator --> Hos --> Emitter --> Service --> Router
  Router --> LocProc --> DB
  Router --> SnapProc --> DB
  Orchestrator --> DB
```

---

## Implementation order (aligned with spec §10)

### Step 1 — Wire Fake ELD to ingestion (no new service)

`IngestionService.handleEvent(dto)` already accepts a plain DTO and has **no HTTP coupling**; the controller only delegates to it.

- Add to **`IngestionModule`**: `exports: [IngestionService]`
- **`FakeEldModule`** imports `IngestionModule` and injects **`IngestionService`** (e.g. emitter calls `handleEvent` for each canonical event)

**Why:** Fake ELD must not self-call HTTP, but it can call the same service method the controller uses. **Estimated effort: ~5 minutes.**

### Step 2 — Prisma schema expansion + migration (+ ingestion DTO for `ELD_SNAPSHOT`)

Add the required enums and models (names may vary if semantics are identical):

- Enums:
  - `EldDutyStatus`: `DRIVING`, `ON_DUTY`, `OFF_DUTY`, `SLEEPER`, `BREAK`
  - `FakeEldRuntimeStatus`: `BOOTSTRAPPED`, `RUNNING`, `PAUSED`, `COMPLETED`, `FAILED`
  - `FakeEldRuntimePhase`: `IDLE`, `TO_PICKUP`, `AT_PICKUP`, `TO_DELIVERY`, `AT_DELIVERY`, `BREAK`, `OFF_DUTY`, `SLEEPER`
  - `TelemetryAlertCode`: `DRIVING_LIMIT`, `SHIFT_LIMIT`, `BREAK_NEEDED`
- Extend existing models:
  - `Driver`: `externalRef`, `currentDutyStatus`, `lastTelemetryAt`
  - `Trip`: **`etaAt DateTime? @map("eta_at")`** — replace current `eta DateTime? @map("eta")` (see migration note below); also add `nextStopType`, `nextStopLabel`, `currentPhase`
  - `Load`: `originLat`, `originLng`, `destinationLat`, `destinationLng`
- **Back-relations for `FakeEldRuntimeState`** (keep Prisma schema consistent when introducing the new model):
  - `Company`: `fakeEldRuntimeStates FakeEldRuntimeState[]`
  - `Driver`: `fakeEldRuntimeState FakeEldRuntimeState?` (one active runtime per driver matches `@@unique([companyId, driverId])`)
  - `Trip`: `fakeEldRuntimeStates FakeEldRuntimeState[]`
- Replace the minimal telemetry tables with the final minimum:
  - `DriverLocation` fields per spec §5.3 (`isCurrent`, speed/ETA/remaining, source ids, etc.) + index `(companyId, driverId, occurredAt desc)`
  - `EldSnapshot` fields per spec §5.4 + index `(companyId, driverId, occurredAt desc)`
- New persisted runtime model:
  - `FakeEldRuntimeState` per spec §5.5
  - `@@unique([companyId, driverId])`

**Trip `eta` → `etaAt` migration (required):** the database migration **must** preserve data using a column rename, e.g. `ALTER TABLE trips RENAME COLUMN eta TO eta_at;`. If `prisma migrate` generates a **drop + add** instead, **manually edit** the generated SQL migration file before applying it. In `schema.prisma` the field must be `etaAt DateTime? @map("eta_at")`.

Also implement the “**only one current row per driver**” rule transactionally (no partial unique needed).

**Ingestion DTO (do in the same step as Prisma — before orchestrator E2E):** in [`api/src/modules/ingestion/dto/ingestion-event.dto.ts`](api/src/modules/ingestion/dto/ingestion-event.dto.ts), today `@IsIn(["LOAD", "DRIVER_LOCATION"])` **rejects** `ELD_SNAPSHOT` at validation. Change to `@IsIn(["LOAD", "DRIVER_LOCATION", "ELD_SNAPSHOT"])` and update the **Swagger `enum`** on `entityType` to match. Without this, tick-driven `ELD_SNAPSHOT` events cannot be exercised end-to-end until much later.

### Step 3 — Deterministic seed for demo tenant

Update seed to create a stable demo fleet:

- ≥8 demo drivers in the demo company
- Stable `Driver.externalRef` and `Trip.externalRef`-style keys so scenarios and ingestion payloads can map correctly
- Trips and loads with origin/destination coordinates

### Step 4 — Scenario catalogs (versioned in repo)

Add:

- `api/src/modules/fake-eld/scenarios/demo-city-catalog.ts` (≥12 cities with fixed lat/lng)
- `api/src/modules/fake-eld/scenarios/demo-driver-scenarios.ts` with `DemoDriverScenario[]` per spec §6.2

Coverage requirements (spec §6.1):

- ≥2 drivers in DRIVING
- ≥1 ON_DUTY
- ≥1 OFF_DUTY
- ≥1 SLEEPER
- ≥1 BREAK
- ≥1 with `driveMinutesRemaining <= 60`
- ≥1 with `shiftMinutesRemaining <= 60`

### Step 5 — FakeEldModule + internal runtime controller

Create module and endpoints (all internal, `X-Internal-Key` protected):

- `POST /internal/fake-eld/runtime/bootstrap` (idempotent, optional reset)
- `POST /internal/fake-eld/runtime/start` (409 `bootstrap_required` when not bootstrapped)
- `POST /internal/fake-eld/runtime/pause`
- `POST /internal/fake-eld/runtime/reset`
- `GET /internal/fake-eld/runtime/status`

### Step 6 — Bootstrap service

`FakeEldBootstrapService`:

- Creates or refreshes `FakeEldRuntimeState` per driver scenario (idempotent)
- Immediately emits initial `DRIVER_LOCATION` and `ELD_SNAPSHOT` events for each driver via **`IngestionService.handleEvent`**

### Step 7 — Pure logic services (no DB writes)

`TelemetrySimulatorService`:

- Haversine distance + linear interpolation along legs
- Mobile phases compute new location, remaining, ETA
- Stationary phases keep location fixed; leg completes after `fixedDurationMinutes`

`HosCalculatorService` (simplified stable rules, spec §7.5–7.6):

- Limits: 660 drive min, 840 shift min, 480 break min
- DRIVING decreases drive/shift/break
- ON_DUTY decreases shift
- BREAK: after 30 min continuous break → reset break counter to 480
- OFF_DUTY/SLEEPER: after 600 min continuous → reset drive to 660, shift to 840, break to 480
- Alerts:
  - `DRIVING_LIMIT` when drive ≤ 60
  - `SHIFT_LIMIT` when shift ≤ 60
  - `BREAK_NEEDED` when break ≤ 30

### Step 8 — Scheduler orchestrator + Redis tick lock

Add `@nestjs/schedule` and implement a 30s tick:

- Acquire `fake_eld:tick_lock` (TTL 25s); if lock fails, log `skipped_due_to_lock`
- Load all `FakeEldRuntimeState` with `status = RUNNING`
- Process each driver in an **isolated transaction** so one failure does not stop the entire tick
- On success: update runtime state and `lastTickAt`
- On driver error: mark that runtime `FAILED`, log reason, continue

### Step 9 — Ingestion processors: `DRIVER_LOCATION` and `ELD_SNAPSHOT`

Add support for `ELD_SNAPSHOT` in:

- Entity router
- Processor/handler implementation

(`entityType` DTO validation and Swagger enum were updated in **Step 2** so orchestrator ticks can be tested E2E.)

Processor responsibilities (spec §8.3 + §7.7):

- Insert history rows and maintain exactly one `isCurrent = true` row per driver (transactional flip)
- Tenant-aware: companyId resolved internally from `companySlug`
- Idempotent where possible (`sourceEventId`/`dedupKey` should not create duplicate “current” rows)
- Update:
  - `Trip.etaAt`, `Trip.nextStopType`, `Trip.nextStopLabel`
  - `Driver.currentDutyStatus`, `Driver.lastTelemetryAt`

---

## Minimal test plan (spec §11)

- Unit tests:
  - Haversine + interpolation correctness
  - HOS calculation rules and resets (BREAK 30m; OFF_DUTY/SLEEPER 600m)
- Integration tests:
  - `bootstrap` creates the correct number of runtime states + emits initial telemetry
  - `start` + one tick updates location/ETA for at least one driver
  - `pause` stops state from changing
  - Dedup: same `sourceEventId`/`dedupKey` does not create duplicate current rows
  - Processor updates Trip ETA after `DRIVER_LOCATION`

---

## Definition of Done (spec §12)

- Prisma migrate + seed succeed with the expanded schema
- Demo company has ≥8 drivers and scenarios cover all required duty statuses and alerts
- Internal runtime endpoints work and are idempotent where required
- After at least one tick, at least one driver’s location and ETA change
- Telemetry enters domain **only** via ingestion pipeline (no direct write shortcuts)
- `DriverLocation` and `EldSnapshot` keep history and exactly one current record per driver
- At least one driver has each alert: `DRIVING_LIMIT`, `SHIFT_LIMIT`, `BREAK_NEEDED`
- `Trip.etaAt` updates from telemetry processing
- README includes setup + curl examples for all endpoints
