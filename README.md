# Optilium — backend (Nest API + Supabase Postgres)

This monorepo’s **canonical Phase 1A path** is the **NestJS API** in [`api/`](api/) with **Prisma** migrations on **PostgreSQL** (hosted on Supabase) and **Redis** (e.g. Upstash). **Docker Compose is not required**; use live provider connection strings from the Supabase and Upstash dashboards.

**Repository layout:** the **root** holds the npm **workspace**, [`.env.example`](.env.example) (template) plus your local `.env` (gitignored), and `docs/`; the **runnable Nest app**, `src/`, and `prisma/` live under [`api/`](api/) (`npm run api:*` scripts delegate there).

**Which document is binding:** the primary functional spec for this phase is **Optilium Backend Foundation Implementation Spec — Faza 1A (integrated)** (minimal API §8, Koraci, DoD §11, env §10). The **Kickoff Brief** is broader onboarding; where it disagrees (e.g. Docker Compose, queue/event skeletons, `tenants` module layout), this repo follows the Implementation Spec and records calls in [`docs/phase-1a-dod-checklist.md`](docs/phase-1a-dod-checklist.md).

**Canonical database migrations** for the Nest stack live in [`api/prisma/migrations/`](api/prisma/migrations/). Older Supabase CLI SQL and Edge Function sources were **removed** from this repo; use Prisma + Nest only for new work ([baseline A](docs/database-reset-baseline-a.md)).

> [!IMPORTANT]
> **Update (2026-04-10)** — foundation hardening (Phase 1A)
>
> - **Ingestion**: unknown `entityType` now **fails loudly** with **HTTP 400** and logs a warning (no “silent success”).
> - **Config**: `validate-env` now requires `PORT`, `NODE_ENV`, `JWT_ACCESS_EXPIRES_IN`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (in addition to existing required env vars).
> - **Tenancy**: tenant identity for protected routes remains **JWT-only**; global `SUPER_ADMIN` without `companyId` is supported via a DB constraint + RLS policy + JWT strategy exception.
> - **Tenants module**: added a minimal `TenantsModule` skeleton (foundation aligned to the implementation spec).
> - **E2E**: added tests for unknown `entityType` (400), load dedup by `dedupKey` (no duplicate rows), and “tenant must not come from request body”.
>
> **Supabase note**: if direct Postgres (`db.<ref>.supabase.co:5432`) is unreachable on your network (often due to IPv6 routing), use the **Supabase pooler** host for `DATABASE_URL` (and include `pgbouncer=true` if provided by Supabase).

> [!NOTE]
> ### Update — <span style="color:#1a7f37">2026-04-27</span> — <span style="color:#1a7f37">Faza 3C: Action Priority Board i Load Negotiation API</span>
>
> - **ActionPriorityModule** (`api/src/modules/action-priority/`): novi modul registrovan u `AppModule`. Zatvara desnu stranu Command Centera — dispatcher klikne Book ili Book & Contact nad preporukom i load odmah ulazi u Action Priority Board.
> - **Prisma migracija `20260427_add_action_priority_board`:** 6 novih enum-a (`ContactStatus`, `BrokerReplyStatus`, `BookingStatus`, `BoardCaseStatus`, `CaseSource`, `PriorityBucket`) i 2 nova modela (`LoadNegotiationCase`, `LoadNegotiationEvent`). Unique index `[companyId, loadId]` garantuje da jedan load ima najviše jedan aktivan case po tenant-u.
> - **POST `/command-center/action-priority-board/book`**: upsert logika — ako case postoji, update-uje; ako je BOOKED, vraća 409 Conflict. `companyId` dolazi isključivo iz JWT tokena, nikad iz body-ja.
> - **POST `/command-center/action-priority-board/book-and-contact`**: identično kao `/book`, ali postavlja `contactStatus=CONTACT_PENDING` i upisuje event `BOOK_AND_CONTACT_CLICKED`.
> - **GET `/command-center/action-priority-board`**: lista aktivnih case-ova sa filterima (`search`, `contactStatus`, `brokerReplyStatus`, `bookingStatus`, `dispatcherUserId`, `priorityBucket`, `page`, `limit`). Sortira po `priorityScore DESC → pickupWindowStart ASC → updatedAt DESC`.
> - **GET `/command-center/action-priority-board/:caseId`**: kompletan detail modal payload — load info, broker, case stanja, insight blok i history (last 20 events).
> - **PATCH `/command-center/action-priority-board/:caseId/status`**: validira dozvoljene tranzicije (ContactStatus, BrokerReplyStatus, BookingStatus) i vraća 400 za nedozvoljeni prelaz.
> - **POST `/command-center/action-priority-board/:caseId/contact-attempt`**: incrementuje `contactAttemptsCount`, postavlja `lastContactAt`, auto-transituje `NOT_CONTACTED → CONTACT_PENDING`.
> - **POST `/command-center/action-priority-board/:caseId/notes`**: zamjenjuje ili dodaje note na case.
> - **CasePriorityService**: rule-based priority score 0-100 → CRITICAL/HIGH/MEDIUM/LOW bucket. Faktori: pickup window hitnost (+25/+15), load expiry (+20), booking status (+20), broker reply (+15), follow-up potreban (+10), matching score bonus (max +10).
> - **CaseInsightService**: rule-based insight bez LLM-a. Računa `rateDirection` (UP/FLAT/DOWN), `bookingWindowLabel` (BOOK_NOW/THIS_HOUR/TODAY), `rateIncreaseProbability` (HIGH/MEDIUM/LOW), `negotiationMinUsd/MaxUsd` (raspon ±3%/±6%/±10% oko rateUsd), `recommendedAction` (CALL_BROKER/SEND_EMAIL/WAIT/FOLLOW_UP/CONFIRM_BOOKING).
> - **Audit trail**: svaka komanda koja mijenja case upisuje red u `LoadNegotiationEvent` (BOOK_CLICKED, BOOK_AND_CONTACT_CLICKED, STATUS_UPDATED, CONTACT_ATTEMPT_RECORDED, NOTE_ADDED).
> - **Testovi**: 4 nova spec fajla, 52 novih testova — sve prolaze. Ukupno 180 testova (23 suites) prolaze.
>
> **Curl primjeri:**
> ```bash
> # Login
> curl -X POST http://localhost:3000/auth/login \
>   -H "Content-Type: application/json" \
>   -d '{"email":"dispatcher@demo.com","password":"ChangeMe123!"}'
>
> # Book (uzeti loadId i driverId iz /command-center/drivers/:id/recommendations)
> curl -X POST http://localhost:3000/command-center/action-priority-board/book \
>   -H "Authorization: Bearer {token}" \
>   -H "Content-Type: application/json" \
>   -d '{"driverId":"...","loadId":"...","sourceMode":"SMART","recommendationId":"..."}'
>
> # Book & Contact
> curl -X POST http://localhost:3000/command-center/action-priority-board/book-and-contact \
>   -H "Authorization: Bearer {token}" \
>   -H "Content-Type: application/json" \
>   -d '{"driverId":"...","loadId":"...","sourceMode":"HOT"}'
>
> # Board lista
> curl "http://localhost:3000/command-center/action-priority-board?priorityBucket=CRITICAL" \
>   -H "Authorization: Bearer {token}"
>
> # Detail modal
> curl http://localhost:3000/command-center/action-priority-board/{caseId} \
>   -H "Authorization: Bearer {token}"
> ```

> [!NOTE]
> ### Update — <span style="color:#e85c2c">2026-04-25</span> — <span style="color:#e85c2c">Faza 3B: Driver i ELD Command Center API</span>
>
> - **CommandCenterModule** (`api/src/modules/command-center/`): novi read-only dispatcher modul učitan u `AppModule`. Ne uvodi novu poslovnu logiku — sabira podatke iz faza 1A/2A/2B/3A u jedan stabilan response contract za frontend Command Center.
> - **Auth**: svi endpointi zaštićeni Bearer JWT guardom (`AuthGuard("jwt")`). `companyId` dolazi isključivo iz verified JWT konteksta (`@CurrentUser()`), nikad iz query parametra ili body-ja — tenant izolacija je garantovana na svakom upitu.
> - **GET `/command-center/eld-overview`**: jedan Prisma query po kompaniji koji dohvaća sve vozače s `isCurrent` EldSnapshot-om; aggregacija u memoriji. Vraća `driverStatus.*Count` (DRIVING/ON_DUTY/OFF_DUTY/SLEEPER/BREAK), `timeAlerts.*Count` (drive limit / shift limit / BREAK_NEEDED) i summary (totalDrivers, activeDrivers, lastComputedAt). Pragovi čitaju iz `ELD_ALERT_DRIVE_LIMIT_THRESHOLD_MIN` / `ELD_ALERT_SHIFT_LIMIT_THRESHOLD_MIN` (default 60 min).
> - **GET `/command-center/drivers`**: dva paralelna Prisma query-ja (count + findMany) — bez N+1 pattern-a. Uključuje active trip s truckovima i loadom, `isCurrent` lokaciju. Podržava `?search` (ILIKE po fullName, uvijek scoped na companyId), `?page` i `?pageSize` (default 25, max 100). Response envelope: `{ success, data: { items[], pagination }, error, meta: { requestId, durationMs } }`.
> - **GET `/command-center/drivers/:id`**: 4 paralelna query-ja (driver + trip/truck/load, SMART recs, HOT recs, earnings). Ako `driverId` pripada drugoj kompaniji — `NotFoundException` (ne izlaže koji tenant ga ima). Vraća driver profil, truck, qualifications (null placeholder — polja ne postoje u shemi), activeTrip snapshot, earnings i recommendations inline.
> - **GET `/command-center/drivers/:id/recommendations`**: zaseban endpoint koji vraća `{ smart: [...], hot: [...] }` — čita persisitirane `DriverLoadRecommendation` zapise iz Faze 3A. Vraća `[]` ako nema zapisa, nikad 500. Svaka stavka sadrži: recommendationId, mode, rank, loadId, loadRef, origin, destination, equipmentType, distanceMiles, weightLb, rateUsd, ratePerMileUsd, pickupWindow, broker (name/email/phone), score, effectiveLocationType, deadheadMinutes.
> - **EarningsSummary helper**: suma `rateUsd` kompletiranih tripova za prethodnih 24h / 7 dana / 30 dana (UTC). Vraća 0 ako nema dovoljno podataka — bez fake iznosa.
> - **`formatEta()` helper**: derivira `etaLabel` iz `etaMinutes` — `"~X min"`, `"~Xh Ym"` ili `"~Xh"`.
> - **Nema novih migracija** — svi modeli (Driver, Truck, Trip, Load, DriverLocation, EldSnapshot, DriverLoadRecommendation, Broker) već postoje od prethodnih faza.
> - **Env varijable** (dodane u `.env`): `COMMAND_CENTER_API_ENABLED`, `COMMAND_CENTER_DEFAULT_PAGE_SIZE=25`, `COMMAND_CENTER_MAX_PAGE_SIZE=100`, `ELD_ALERT_DRIVE_LIMIT_THRESHOLD_MIN=60`, `ELD_ALERT_SHIFT_LIMIT_THRESHOLD_MIN=60`.
> - **Testovi**: 4 nova spec fajla, 35 novih testova — `eld-overview.service.spec.ts` (7), `driver-list.service.spec.ts` (12), `driver-details.service.spec.ts` (8), `recommendation.service.spec.ts` (8). Svih 128 testova (19 suites) prolaze.

> [!NOTE]
> ### Update — <span style="color:#b08800">2026-04-23</span> — <span style="color:#b08800">Faza 3A: Matching i Feasibility Engine</span>
>
> - **MatchingModule** (`api/src/modules/matching/`): novi modul učitan u `AppModule`. Sadrži projection, feasibility, scoring, persistence, read i runtime servise, plus scheduler.
> - **Prisma schema (migration `20260423000000`):** novi enum-i `RecommendationMode` (`SMART`/`HOT`) i `EffectiveLocationType` (`CURRENT`/`PROJECTED`); novi model `DriverLoadRecommendation` s unique index `[companyId, driverId, mode, rank]` i FK-ovima na `Company`, `Driver`, `Load`.
> - **DriverAvailabilityProjectionService:** za svakog vozača određuje efektivnu polazišnu točku: `CURRENT` (nema aktivnog tripa ili ETA > 6h) ili `PROJECTED` (aktivan trip, ETA ≤ 6h → targetLat/Lng). `availableAt` = sada ili ETA + 30 min break buffer ako `BREAK_NEEDED`. Projicirani HOS = `max(0, driveMin - tripRemainingDriveMin)`.
> - **Travel model (MVP, bez routing API):** `airDistance = haversine(effectivePoint, origin)`; `roadDistance = air × 1.18`; `deadheadMinutes = ceil(road / 50 × 60)`; `linehaulMinutes = ceil(distanceMiles / 50 × 60)`; `bufferMinutes = 20`. Koristi `haversineMiles()` iz `fake-eld/services/telemetry-math.ts` — bez dupliciranja.
> - **CandidateSelectionService:** dohvaća max 150 loadova po vozaču (`MATCHING_MAX_CANDIDATES_PER_DRIVER`), filtrirano na `marketStatus=OPEN`, `expiresAt > now`, `brokerId IS NOT NULL`, koordinate i pickup window prisutni, exact equipment match. Sortira haversine distance od effective location.
> - **LoadFeasibilityService — hard gate:** REJECT reason codes: `MISSING_REQUIRED_FIELDS`, `EXPIRED`, `EQUIPMENT_MISMATCH`, `NO_CURRENT_LOCATION`, `PICKUP_WINDOW_MISSED`, `NO_HOS_CAPACITY`. Load koji ne prolazi **ne ulazi u scoring** ni s lošim skorom.
> - **SMART scoring** (tezine): feasibilitySlack 30% · deadheadProximity 25% · rateQuality 20% · pickupTimingFit 15% · brokerQuality 10%.
> - **HOT scoring** (tezine): urgency 30% · feasibilitySlack 25% · rateQuality 20% · deadheadProximity 15% · brokerQuality 10%.
> - **RecommendationPersistenceService:** za svakog vozača čuva top K (default 10) SMART i HOT preporuka u jednoj transakciji (DELETE stare → INSERT nove, rank 1..K bez rupa). `expiresAt = now + 5 min`.
> - **Scheduler (`@Interval(120_000)`):** `MatchingScheduler.onTick()` recomputira sve aktivne vozače `demo` kompanije ako je `MATCHING_ENABLED=true`.
> - **Interni endpointi:** `POST recompute-all`, `POST recompute-driver/:id`, `GET status`, `GET recommendations`, `GET feasibility-debug` — svi zaštićeni istim `X-Internal-Key` guardom.
> - **Testovi:** 4 nova spec fajla (24 testa) — `driver-availability-projection.service.spec.ts`, `load-feasibility.service.spec.ts`, `recommendation-scoring.service.spec.ts`, `recommendation-persistence.service.spec.ts`. Svi prolaze.

> [!NOTE]
> ### Update — <span style="color:#6f42c1">2026-04-21</span> — <span style="color:#6f42c1">Faza 2B: Fake Load Board Runtime i Load Market Feed Engine</span>
>
> - **FakeLoadboardModule** (`api/src/modules/fake-loadboard/`): novi modul učitan u `AppModule`. Sadrži scheduler, Redis lock, broker/lane-template/equipment kataloge, generator engine, fingerprint dedup servis i interni kontroler.
> - **Scheduler (120s ciklus):** `FakeLoadboardScheduler` koristi `@Interval(120_000)` i Redis distributed lock (`fake_loadboard:cycle_lock`, TTL 110s) — isti ciklus ne može biti pokrenut dvaput paralelno.
> - **Market generation engine:** `LoadMarketGeneratorService` u svakom ciklusu generira 18–40 listinga po `FAKE_LOADBOARD_RELEVANT_RATIO` pravilu — **≥ 70 %** listinga geografski relevantno za aktivne ili uskoro slobodne vozače (haversine ≤ 150 mi od `DriverLocation.isCurrent`), ostatak market noise.
> - **Ingestion contract:** svaki listing ulazi isključivo kroz `IngestionService.handleEvent()` kao `entityType: "LOAD"` / `eventType: "UPSERT"` — **bez direktnog write-a** u Load tablicu i bez zaobilaženja `rawPayload` + `normalizedPayload` zapisa.
> - **Fingerprint dedup:** `LoadFingerprintService` izračunava stabilni key `origin|destination|pickup_hour_bucket|equipment_type|weight_band|broker_key`; `LoadIngestionHandler` radi lookup po `dedupKey` → `fingerprint` → INSERT ili UPDATE (bez duplikata kroz više ciklusa). Svaki ciklus logira `dedup` count.
> - **Prisma schema (migration `20260421120000`):** novi modeli `Broker` (12 seed brokera, `companyId` nullable za globalne demo zapise) i `FakeLoadboardRuntimeState` (`runtimeKey` unique, ciklus statistike); `Load` model proširen sa: `sourceSystem`, `sourceListingId`, `brokerId` (FK → Broker), `marketStatus` enum (`OPEN`/`EXPIRED`/`REMOVED`), `equipmentType`, `weightLb`, `distanceMiles`, `rateUsd`, `ratePerMileUsd`, `pickupWindowStart`, `pickupWindowEnd`, `expiresAt`, `fingerprint`; novi indeksi `[companyId, fingerprint]` i `[companyId, sourceListingId]`.
> - **Seed:** `prisma/seed.ts` proširen sa 12 demo brokera (profili: brzi < 5 min, srednji 5–20 min, spori > 20 min; equipment kombinacije: Dry Van, Reefer, Flatbed, Power Only).
> - **Katalozi (in-memory TypeScript):** `brokers.catalog.ts` (12 brokera), `lane-templates.catalog.ts` (30 sablona — ≥ 8 kratkih < 300 mi, ≥ 8 srednjih 300–700 mi, ≥ 6 dugih > 700 mi; regioni: Midwest, South, Southeast, Northeast, Texas, West), `equipment.catalog.ts` (rate range po tipu opreme).
> - **Rate logika:** Dry Van $2.00–4.20/mi · Reefer $2.30–4.80/mi · Flatbed $2.40–5.20/mi · Power Only $1.80–3.20/mi; `rateUsd` = `typicalMiles × ratePerMile × rand(0.85–1.15)`; `expiresAt` = now + rand(45 min, 6 h); expirirani listinzi se označavaju `EXPIRED` na početku svakog ciklusa.
> - **Interni endpointi:** `POST bootstrap`, `start`, `pause`, `reset`, `cycle-now` i `GET status`, `listings` — svi zaštićeni istim `X-Internal-Key` guardom.
> - **Ingestion router proširenje:** `IngestionEntityRouterService.route()` vraća `{ dedupHit?: boolean }`; `IngestionService.handleEvent()` prosljeđuje signal generatoru za tačno statistike po ciklusu.
> - **Testovi:** 3 nova test suite-a (23 nova assert-a) — `load-fingerprint.service.spec.ts` (determinizam, hour bucket, weight band), `fake-loadboard-state.service.spec.ts` (getOrCreate, setPaused, recordCycleResult), `load-market-generator.service.spec.ts` (katalog integritet, relevance logika). Svi postojeći testovi (40/40) prolaze.

> [!NOTE]
> ### Update — <span style="color:#1a7f37">2026-04-16</span> — <span style="color:#1a7f37">Faza 2A: Fake ELD Runtime i Driver Telemetry Engine</span>
>
> - **Fake ELD module** (`api/src/modules/fake-eld/`): novi `FakeEldModule` sa svim servisima, scheduler-om i internim kontrolerom. Učitan u `AppModule` zajedno sa `ScheduleModule.forRoot()`.
> - **Scheduler (30s tick):** `FakeEldRuntimeOrchestratorService` koristi `@nestjs/schedule` Interval i Redis distributed lock (`fake_eld:tick_lock`, TTL 25s) — isti tick ne može biti obrađen dvaput u višeinstančnom deploymentu.
> - **Telemetry simulacija:** `TelemetrySimulatorService` implementira haversine distancu + linearnu interpolaciju pozicije za mobilne faze (`TO_PICKUP`, `TO_DELIVERY`); stacionarne faze (`AT_PICKUP`, `AT_DELIVERY`, `BREAK`, `OFF_DUTY`, `SLEEPER`) prate trajanje bez pomicanja koordinata.
> - **HOS logika:** `HosCalculatorService` implementira MVP pravila (11h drive / 14h shift / 30min break reset / 10h off-duty full reset) i generira `alertCodes` (`DRIVING_LIMIT`, `SHIFT_LIMIT`, `BREAK_NEEDED`).
> - **Ingestion contract:** `FakeEldIngestionEmitterService` šalje `DRIVER_LOCATION` i `ELD_SNAPSHOT` evente isključivo kroz `IngestionService.handleEvent()` — **bez direct write** u domain tablice i bez HTTP self-call.
> - **Prisma schema (migration `20260416180000`):** dodani enum-i `EldDutyStatus`, `FakeEldRuntimeStatus`, `FakeEldRuntimePhase`, `TelemetryAlertCode`; prošireni modeli `Driver` (`externalRef`, `currentDutyStatus`, `lastTelemetryAt`), `Trip` (`etaAt` rename iz `eta`, `nextStopType`, `nextStopLabel`, `currentPhase`), `Load` (koordinate pickup/delivery); novi finalni modeli `DriverLocation` i `EldSnapshot` sa `isCurrent`, `sourceSystem`, HOS poljima; novi model `FakeEldRuntimeState`; RLS politike za sve tri nove tablice.
> - **Ingestion procesori:** novi `processors/driver-location.processor.ts` (zamjena za placeholder handler) i `processors/eld-snapshot.processor.ts` — oba transakcijski upravljaju `isCurrent` flagom, ažuriraju `Driver.currentDutyStatus` i `Trip.etaAt`; idempotentni po `sourceEventId`.
> - **Router:** `IngestionEntityRouterService` proširen za `ELD_SNAPSHOT` granu; `IngestionModule` exportira `IngestionService` za programski pristup iz `FakeEldModule`.
> - **DTO:** `entityType` validacija proširena sa `ELD_SNAPSHOT` (`@IsIn`).
> - **Seed:** determinističkih 8 demo drivera sa stabilnim `externalRef` (`driver_001`–`driver_008`), truckovi, loadovi s koordinatama pickup/delivery, aktivni tripovi — potrebni za bootstrap scenarija.
> - **Scenario katalog:** `demo-city-catalog.ts` (12 gradova s koordinatama) i `demo-driver-scenarios.ts` (8 scenarija koji pokrivaju sve duty statuse i HOS alert slučajeve iz spec §6).
> - **Interni endpointi:** `POST /internal/fake-eld/runtime/bootstrap`, `start`, `pause`, `reset`, `GET /status` — svi zaštićeni `X-Internal-Key` guardom (isti mehanizam kao ingestion).
> - **Implementacijski plan:** [`docs/phase-2a-implementation-plan.md`](docs/phase-2a-implementation-plan.md) — korak-po-korak plan sa DoD checklistom.

> [!NOTE]
> ### Update — <span style="color:#0969da">2026-04-13</span>
>
> - **Ingestion audit:** three short tenant transactions (`RECEIVED` → router + `PROCESSED`, or `FAILED` on error); Step C audit write failures are logged at **error** and never replace the **original** HTTP error returned to the client. `TenantPrismaService.withCompanyIdTransaction` supports this pattern under RLS.
> - **Ingestion validation:** `dedupKey` trim alignment, `entityType` restricted at DTO level, `DRIVER_LOCATION` payload checks (lat/lng pair and ranges).
> - **Errors:** extra Prisma known-request mappings (e.g. P2014, P2016, P2034); clearer `ValidationPipe` multi-message handling in the global exception filter.
> - **Observability:** `x-request-id` middleware (echoed on responses), `meta.requestId` on API envelopes, request id in access-style logs.
> - **CI & quality:** GitHub Actions workflow **CI** (`lint:check`, build, unit tests); root script `npm run api:lint:check`.
> - **Docs & DX:** Swagger polish on auth / companies / users; [`.env.example`](.env.example) comments aligned with `validate-env`; `.claude/` gitignored for local assistant artifacts.
> - **Tests:** unit tests for ingestion (including Step C failure swallow) and exception filter; e2e asserts `ingestion_events` reaches `FAILED` after a handler validation error.

---

## Nest API — local setup (Phase 1A)

```bash
npm install
cp .env.example .env   # DATABASE_URL (pooler), DIRECT_URL (migrations), REDIS_URL, JWT_*, …
# After baseline reset on target DB when needed (see docs/database-reset.md):
npm run api:prisma:generate
npm run api:prisma:migrate
npm run api:prisma:seed
npm run api:dev
```

With `NODE_ENV=development`, **OpenAPI (Swagger UI)** is at `http://localhost:3000/docs` (Bearer JWT and `x-internal-key` in “Authorize”). It is **not** served when `NODE_ENV` is `production` or `test`; set `ENABLE_SWAGGER=true` to enable elsewhere (e.g. staging).

**Prerequisites:** Supabase project (Postgres URLs), Upstash Redis (`REDIS_URL`), Node.js 20+.

### Phase 1A API contract (Implementation Spec §8)

These routes match the **minimal API v1** table in the implementation spec:

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/health` | none | Liveness + Postgres + Redis status |
| `POST` | `/auth/login` | none | Email/password → JWT (`userId`, `companyId`, `role`) |
| `GET` | `/users/me` | Bearer JWT | Current user profile |
| `GET` | `/companies/me` | Bearer JWT | Current user’s company |
| `POST` | `/internal/ingestion/events` | `X-Internal-Key` | Canonical ingestion (raw + normalized + router) |

### Phase 3B — Driver i ELD Command Center API

Dispatcher-facing read API koji puni Command Center frontend (Fleet ELD Overview, driver grid, Driver Details modal). Svi endpointi rade s Bearer JWT — `companyId` dolazi isključivo iz tokena.

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/command-center/eld-overview` | Bearer JWT | Fleet ELD kartice: status po vozaču, time alerts, summary |
| `GET` | `/command-center/drivers` | Bearer JWT | Tabela vozača sa search, paging, route, ETA, truck |
| `GET` | `/command-center/drivers/:id` | Bearer JWT | Driver Details modal: profil, trip snapshot, earnings, recommendations |
| `GET` | `/command-center/drivers/:id/recommendations` | Bearer JWT | SMART + HOT preporuke za vozača (rank redosljed) |

```bash
BASE=http://localhost:3000

# 1. Login
TOKEN=$(curl -sS -X POST "$BASE/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.local","password":"ChangeMe123!"}' | jq -r .accessToken)

# 2. ELD Overview
curl -sS "$BASE/command-center/eld-overview" \
  -H "Authorization: Bearer $TOKEN" | jq .
# → { driverStatus: { driveCount, onDutyCount, ... }, timeAlerts: { drivingLimitCount, ... }, summary: { ... } }

# 3. Driver list (search + page)
curl -sS "$BASE/command-center/drivers?page=1&pageSize=10&search=John" \
  -H "Authorization: Bearer $TOKEN" | jq '.data.pagination'
# → { page: 1, pageSize: 10, totalItems: N, totalPages: M }

# 4. Driver details modal
DRIVER_ID=$(curl -sS "$BASE/command-center/drivers" \
  -H "Authorization: Bearer $TOKEN" | jq -r '.data.items[0].driverId')

curl -sS "$BASE/command-center/drivers/$DRIVER_ID" \
  -H "Authorization: Bearer $TOKEN" | jq '{driver:.driver,earnings:.earnings,smart:(.recommendations.smart|length),hot:(.recommendations.hot|length)}'

# 5. Standalone recommendations
curl -sS "$BASE/command-center/drivers/$DRIVER_ID/recommendations" \
  -H "Authorization: Bearer $TOKEN" | jq '{smart:(.smart|length),hot:(.hot|length)}'

# 6. Cross-tenant security check — mora vratiti 404
curl -sS "$BASE/command-center/drivers/00000000-0000-0000-0000-000000000000" \
  -H "Authorization: Bearer $TOKEN" | jq .statusCode
```

**Frontend field mapping — Driver Details:**

| Frontend field | API path | Source |
|---|---|---|
| Driver name | `driver.fullName` | `drivers.full_name` |
| ELD status | `driver.status` | `drivers.status` (account) |
| Truck unit | `truck.unitNumber` | `trucks.unit_number` via active trip |
| Route label | `activeTrip.routeOrigin` + `routeDestination` | `loads.origin` / `loads.destination` |
| Load ref | `activeTrip.activeLoadRef` | `loads.source_listing_id` (fallback: `external_ref`) |
| Current city | `activeTrip.currentLocationLabel` | `driver_locations.city, state_code` (isCurrent) |
| ETA | `activeTrip.etaMinutes` + `etaLabel` | `driver_locations.eta_minutes` |
| SMART recs | `recommendations.smart[]` | `driver_load_recommendations` (mode=SMART, rank ASC) |
| HOT recs | `recommendations.hot[]` | `driver_load_recommendations` (mode=HOT, rank ASC) |
| Earnings | `earnings.previousDayUsd` / `previousWeekUsd` / `previousMonthUsd` | Suma `loads.rate_usd` kompletiranih tripova |

**Env varijable za Fazu 3B:**

| Varijabla | Default | Svrha |
|-----------|---------|-------|
| `COMMAND_CENTER_API_ENABLED` | `true` | Feature flag |
| `COMMAND_CENTER_DEFAULT_PAGE_SIZE` | `25` | Default stranica u driver listi |
| `COMMAND_CENTER_MAX_PAGE_SIZE` | `100` | Maksimalan pageSize |
| `ELD_ALERT_DRIVE_LIMIT_THRESHOLD_MIN` | `60` | Drive minutes ispod kojih se broji kao alert |
| `ELD_ALERT_SHIFT_LIMIT_THRESHOLD_MIN` | `60` | Shift minutes ispod kojih se broji kao alert |

### Phase 3A — Matching i Feasibility Engine

Nakon što su 2A (ELD telemetry) i 2B (loadboard feed) pokrenuti, matching engine automatski računa SMART i HOT preporuke svakih 120 sekundi. Preporuke se čitaju iz `driver_load_recommendations` tablice — **bez ponavljanja računanja na svakom requestu**.

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `POST` | `/internal/matching/runtime/recompute-all` | `X-Internal-Key` | Recompute preporuka za sve aktivne vozače |
| `POST` | `/internal/matching/runtime/recompute-driver/:driverId` | `X-Internal-Key` | Recompute samo za jednog vozača |
| `GET`  | `/internal/matching/runtime/status` | `X-Internal-Key` | Zadnji recompute stats (driversProcessed, passed, rejected...) |
| `GET`  | `/internal/matching/drivers/:driverId/recommendations` | `X-Internal-Key` | SMART + HOT top 10 preporuka s `scoreBreakdown` |
| `GET`  | `/internal/matching/drivers/:driverId/feasibility-debug` | `X-Internal-Key` | Svi kandidati s reason codom (PASS / REJECT + razlog) |

```bash
BASE=http://localhost:3000
KEY="$INTERNAL_INGESTION_KEY"

# 1. Recompute svih vozača
curl -sS -X POST "$BASE/internal/matching/runtime/recompute-all?companySlug=demo" \
  -H "X-Internal-Key: $KEY"
# → { driversProcessed, totalCandidates, totalPassed, totalRejected, smartInserted, hotInserted, durationMs }

# 2. Recompute jednog vozača
curl -sS -X POST "$BASE/internal/matching/runtime/recompute-driver/<driverId>?companySlug=demo" \
  -H "X-Internal-Key: $KEY"
# → { driverId, candidatesTotal, passed, rejected, smartInserted, hotInserted }

# 3. Status zadnjeg ciklusa
curl -sS "$BASE/internal/matching/runtime/status" \
  -H "X-Internal-Key: $KEY"

# 4. Čitanje preporuka za vozača
curl -sS "$BASE/internal/matching/drivers/<driverId>/recommendations?companySlug=demo" \
  -H "X-Internal-Key: $KEY"
# → { smart: [ { rank, totalScore, mode, deadheadMiles, scoreBreakdown, load: {...} }, ...], hot: [...] }

# 5. Feasibility debug — zašto je koji load prošao ili otpao
curl -sS "$BASE/internal/matching/drivers/<driverId>/feasibility-debug?companySlug=demo" \
  -H "X-Internal-Key: $KEY"
# → { projection: {...}, candidates: [{ loadId, feasibility: { status, reason, deadheadMiles, ... } }, ...] }
```

**Env varijable za Fazu 3A:**

| Varijabla | Default | Svrha |
|-----------|---------|-------|
| `MATCHING_ENABLED` | `false` | Uključuje/gasi automatski scheduler |
| `MATCHING_INTERVAL_SECONDS` | `120` | Interval recompute-a (sekunde) |
| `MATCHING_MAX_CANDIDATES_PER_DRIVER` | `150` | Maksimalan candidate set po vozaču |
| `MATCHING_TOP_K` | `10` | Broj preporuka koje se čuvaju po modu |
| `MATCHING_ROAD_FACTOR` | `1.18` | Množilac za haversine → road distance |
| `MATCHING_AVG_SPEED_MPH` | `50` | Prosječna brzina za MVP travel model |
| `MATCHING_OPERATIONAL_BUFFER_MINUTES` | `20` | Fixed buffer u feasibility računanju |

### Phase 2B — Fake Load Board runtime (market feed)

After `prisma migrate` + `prisma seed`, the load board simulator can be bootstrapped. Load listinzi ulaze **isključivo** kroz ingestion (`LOAD` entity). Ciklus se pokreće automatski svakih 120 sekundi ili ručno putem `cycle-now`. Control plane (isti internal key kao ingestion):

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `POST` | `/internal/fake-loadboard/runtime/bootstrap` | `X-Internal-Key` | Kreira `FakeLoadboardRuntimeState` i pokreće inicijalni ciklus |
| `POST` | `/internal/fake-loadboard/runtime/start` | `X-Internal-Key` | Uklanja pauzu, scheduler nastavlja automatske cikluse |
| `POST` | `/internal/fake-loadboard/runtime/pause` | `X-Internal-Key` | Pauzira scheduler bez gašenja aplikacije |
| `POST` | `/internal/fake-loadboard/runtime/reset` | `X-Internal-Key` | Briše `RuntimeState`; opcionalno čisti Load zapise (`clearLoads: true`) |
| `POST` | `/internal/fake-loadboard/runtime/cycle-now` | `X-Internal-Key` | Odmah pokreće jedan generation ciklus |
| `GET`  | `/internal/fake-loadboard/runtime/status` | `X-Internal-Key` | RuntimeState + statistike zadnjeg ciklusa |
| `GET`  | `/internal/fake-loadboard/runtime/listings` | `X-Internal-Key` | Debug: zadnjih N Load zapisa sa `sourceSystem='fake-loadboard'` |

**Suggested flow:** `bootstrap` → `cycle-now` → `status` (provjeri `lastCycleGeneratedCount` ≥ 18). Nakon drugog `cycle-now` `lastCycleDedupCount` > 0 — potvrda da dedup radi. Automatski scheduler zahtjeva `FAKE_LOADBOARD_ENABLED=true` i `REDIS_URL` za lock (`fake_loadboard:cycle_lock`, TTL 110s).

```bash
BASE=http://localhost:3000
KEY="$INTERNAL_INGESTION_KEY"

# 1. Bootstrap + inicijalni ciklus
curl -sS -X POST "$BASE/internal/fake-loadboard/runtime/bootstrap" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d '{"companySlug":"demo"}'

# 2. Ručni ciklus (bez čekanja schedulera)
curl -sS -X POST "$BASE/internal/fake-loadboard/runtime/cycle-now" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d '{"companySlug":"demo"}'

# 3. Provjeri statistike (drugi cycle-now → dedup count > 0)
curl -sS "$BASE/internal/fake-loadboard/runtime/status?companySlug=demo" \
  -H "X-Internal-Key: $KEY"

# 4. Debug: zadnjih 10 listinga
curl -sS "$BASE/internal/fake-loadboard/runtime/listings?companySlug=demo&limit=10" \
  -H "X-Internal-Key: $KEY"

# 5. Pauza schedulera
curl -sS -X POST "$BASE/internal/fake-loadboard/runtime/pause" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d '{"companySlug":"demo"}'

# 6. Start (ukloni pauzu)
curl -sS -X POST "$BASE/internal/fake-loadboard/runtime/start" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d '{"companySlug":"demo"}'

# 7. Reset (bez brisanja loadova)
curl -sS -X POST "$BASE/internal/fake-loadboard/runtime/reset" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d '{"companySlug":"demo","clearLoads":false}'
```

**Env varijable za Fazu 2B:**

| Varijabla | Default | Svrha |
|-----------|---------|-------|
| `FAKE_LOADBOARD_ENABLED` | `false` | Uključuje/gasi automatski scheduler |
| `FAKE_LOADBOARD_INTERVAL_SECONDS` | `120` | Interval automatskog ciklusa (sekunde) |
| `FAKE_LOADBOARD_MIN_LISTINGS` | `18` | Donja granica listinga po ciklusu |
| `FAKE_LOADBOARD_MAX_LISTINGS` | `40` | Gornja granica listinga po ciklusu |
| `FAKE_LOADBOARD_RELEVANT_RATIO` | `0.70` | Udio geografski relevantnih listinga |
| `FAKE_LOADBOARD_NOISE_RATIO` | `0.30` | Maksimalni udio market noise listinga |

### Phase 2A — Fake ELD runtime (demo telemetry)

After `prisma migrate` + `prisma seed`, the demo fleet (8 drivers / trips) can run the **fake ELD** simulator. Telemetry is written **only** through ingestion (`DRIVER_LOCATION`, `ELD_SNAPSHOT`). Control plane (same internal key as ingestion):

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `POST` | `/internal/fake-eld/runtime/bootstrap` | `X-Internal-Key` | Create `FakeEldRuntimeState` rows + initial ingestion events |
| `POST` | `/internal/fake-eld/runtime/start` | `X-Internal-Key` | `BOOTSTRAPPED` / `PAUSED` → `RUNNING` (409 `bootstrap_required` if none) |
| `POST` | `/internal/fake-eld/runtime/pause` | `X-Internal-Key` | `RUNNING` → `PAUSED` |
| `POST` | `/internal/fake-eld/runtime/reset` | `X-Internal-Key` | Delete runtime rows for the tenant and bootstrap again |
| `GET` | `/internal/fake-eld/runtime/status?companySlug=demo` | `X-Internal-Key` | Counters + last tick |

**Suggested flow:** `bootstrap` → `start` → wait ≥30s (scheduler tick) → `status`. Requires `@nestjs/schedule` (installed in `api`) and `REDIS_URL` for cross-instance tick locking (`fake_eld:tick_lock`, TTL 25s).

**Shortcut (recommended for local demo):** set `DEMO_AUTO_SEED=true` in your `.env` to automatically bootstrap + start **Fake ELD** and **Fake Loadboard** on server startup (see `DemoAutoSeedService`).

**Config:** `DEMO_COMPANY_SLUG` controls which tenant is auto-bootstrapped (default `demo`). For a fully hands-off demo, also set `FAKE_LOADBOARD_ENABLED=true` and `MATCHING_ENABLED=true` so the schedulers keep refreshing listings and recommendations.

```bash
BASE=http://localhost:3000
KEY="$INTERNAL_INGESTION_KEY"

curl -sS -X POST "$BASE/internal/fake-eld/runtime/bootstrap" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d "{\"companySlug\":\"demo\",\"resetExisting\":false}"

curl -sS -X POST "$BASE/internal/fake-eld/runtime/start" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d "{\"companySlug\":\"demo\"}"

curl -sS "$BASE/internal/fake-eld/runtime/status?companySlug=demo" \
  -H "X-Internal-Key: $KEY"

curl -sS -X POST "$BASE/internal/fake-eld/runtime/pause" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d "{\"companySlug\":\"demo\"}"

curl -sS -X POST "$BASE/internal/fake-eld/runtime/reset" \
  -H "Content-Type: application/json" -H "X-Internal-Key: $KEY" \
  -d "{\"companySlug\":\"demo\",\"hardReset\":false}"
```

Tenant identity for protected routes comes **only** from the **verified JWT**, never from the client body (Implementation Spec §8).

**Ingestion transaction semantics:** `POST /internal/ingestion/events` uses **three short tenant-scoped transactions** (each sets `optilium.company_id` for RLS): (1) insert `ingestion_events` as `RECEIVED` and commit; (2) run the entity router and mark `PROCESSED` on success, then commit; (3) on handler failure, update the same row to `FAILED` in a separate commit (if that audit update fails, the **original** handler error is still returned to the client and the failure to write `FAILED` is logged at **error** level). Rows can remain `RECEIVED` if step (3) cannot run—see `// TODO: reconciliation` in code and logs with `ingestionEventId`. **Source-system replay** and **dedup keys** remain the primary recovery tools for domain idempotency.

**Database enforcement (§3):** tenant-scoped tables use **PostgreSQL RLS**; the app sets request context (`optilium.company_id`) inside transactions for the runtime DB role (see [`docs/rls-enforcement-runbook.md`](docs/rls-enforcement-runbook.md) and `.env.example` notes on `DATABASE_URL`).

### Additional operational endpoints (not in §8 table)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/ready` | none | Readiness probe (same dependency checks as `/health`; for orchestrators) |

### Handoff artifacts

- **Definition of Done (Implementation Spec §11):** [`docs/phase-1a-dod-checklist.md`](docs/phase-1a-dod-checklist.md) — verification table + recorded product decisions (removed `/tenants/context`, trimmed module footprint).
- Postman: [`docs/postman/optilium-phase-1a-nest.json`](docs/postman/optilium-phase-1a-nest.json) — variables `baseUrl`, `token`, `internalKey`.
- Tenant isolation concepts (JWT, guards, membership vs `User.companyId`): [`docs/tenant-isolation.md`](docs/tenant-isolation.md) — *note: the opening RLS summary table there may lag the live schema; trust migrations + runbook for current DB policy state.*
- **RLS (§3) — operations:** [`docs/rls-enforcement-runbook.md`](docs/rls-enforcement-runbook.md) — runtime role (`optilium_app`), grants, Supabase SQL Editor steps.
- **RLS — planning / history:** [`docs/rls-enforcement-epic.md`](docs/rls-enforcement-epic.md).
- Internal ops (Nest + legacy Edge notes): [`docs/internal-ops.md`](docs/internal-ops.md).

### `curl` examples (Definition of Done)

Run while `npm run api:dev` is up (`BASE=http://localhost:3000`).

```bash
BASE=http://localhost:3000

curl -sS -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"admin@demo.local\",\"password\":\"ChangeMe123!\"}"

TOKEN=YOUR_ACCESS_TOKEN

curl -sS "$BASE/users/me" -H "Authorization: Bearer $TOKEN"
curl -sS "$BASE/companies/me" -H "Authorization: Bearer $TOKEN"

curl -sS "$BASE/health"
curl -sS "$BASE/ready"

curl -sS -X POST "$BASE/internal/ingestion/events" \
  -H "Content-Type: application/json" \
  -H "X-Internal-Key: $INTERNAL_INGESTION_KEY" \
  -d "{\"companySlug\":\"demo\",\"sourceSystem\":\"curl\",\"sourceEventId\":\"curl-1\",\"eventType\":\"UPSERT\",\"entityType\":\"LOAD\",\"occurredAt\":\"2026-04-05T12:00:00Z\",\"dedupKey\":\"demo|curl-dedup-1\",\"payload\":{\"externalRef\":\"CR-1\",\"status\":\"NEW\",\"origin\":\"A\",\"destination\":\"B\"}}"
```

Default demo credentials match `SEED_*` in [`.env.example`](.env.example) unless you changed the seed.

**Tests and CI-style checks:** `npm run api:lint`, `npm run api:lint:check` (lint without auto-fix, for CI), `npm run api:build`, `npm run api:test` (unit). Full e2e: `npm run api:test:e2e` from repo root (sets `E2E=1`) with migrated DB, seed, Redis, and root `.env`. On GitHub, workflow **CI** runs `lint:check`, build, and unit tests on push/PR.

---

## Environment variables

Use **one file**: copy [`.env.example`](.env.example) to **`.env`** in the **repository root**.

When the API or Prisma CLI runs with cwd `api/`, they read **`../.env`**. Do not maintain a separate `api/.env`.

See [`.env.example`](.env.example) for the full list. **Implementation Spec §10** variables (Phase 1A) and **Faza 2A/2B** runtime variables below.

### Frontend integration (CORS)

If your browser-based frontend runs on a different origin (e.g. Vite `http://localhost:5173`, Vercel `https://*.vercel.app`) you must allow it via `CORS_ORIGINS` (comma-separated) in `.env`. See [`.env.example`](.env.example) for examples.

**Faza 2B env additions** (add to `.env`):

```dotenv
# Fake Load Board Runtime (Faza 2B)
FAKE_LOADBOARD_ENABLED=true

Repository actively maintained and under development.
FAKE_LOADBOARD_INTERVAL_SECONDS=120
FAKE_LOADBOARD_MIN_LISTINGS=18
FAKE_LOADBOARD_MAX_LISTINGS=40
FAKE_LOADBOARD_RELEVANT_RATIO=0.70
FAKE_LOADBOARD_NOISE_RATIO=0.30
```
