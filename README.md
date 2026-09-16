# Optilium Backend

Backend API for Optilium — a multi-tenant dispatch and fleet operations platform focused on ELD telemetry, driver operations, load recommendations, matching, and dispatcher workflows.

## Status

🚧 **Active Development**

The backend is being developed as the core API and business-logic layer for the Optilium platform. Some external integrations are currently represented through internal fake/demo adapters and runtimes so the application can be developed and tested before production provider credentials are available.

---

## Overview

Optilium Backend is a NestJS REST API responsible for:

- Authentication and JWT-based access control
- Multi-tenant company isolation
- Driver and fleet data
- ELD telemetry ingestion
- Driver location and HOS state processing
- Fake ELD runtime for development and testing
- Fake Load Board market simulation
- Load matching and feasibility evaluation
- SMART and HOT load recommendations
- Command Center APIs
- Action Priority Board workflows
- Broker contact and booking workflows
- Documents and trip-related operational data
- Redis connectivity and runtime support
- PostgreSQL persistence through Prisma
- API validation, error handling, request tracing, and OpenAPI documentation

The backend is designed so that external data enters through controlled integration and ingestion boundaries rather than being written directly into domain tables.

---

## Architecture

The backend follows a modular NestJS architecture.

High-level flow:

    External / Fake Providers
            ↓
    Integration / Ingestion Layer
            ↓
    Canonical Internal Events
            ↓
    Domain Processors
            ↓
    PostgreSQL / Prisma
            ↓
    Business Services
            ↓
    REST API
            ↓
    Optilium Frontend

The system also contains a separate recommendation pipeline:

    Driver + Truck Context
            +
    Available Loads
            ↓
    Feasibility Evaluation
            ↓
    Candidate Selection
            ↓
    Recommendation Scoring
            ↓
    SMART / HOT Recommendations
            ↓
    Persisted Recommendations
            ↓
    Command Center / Action Priority Board

---

## Core Modules

### Authentication

The authentication module provides email/password login and JWT access tokens.

JWT claims include:

- `userId`
- `companyId`
- `role`

User-facing protected routes use Bearer JWT authentication.

Main endpoint:

- `POST /auth/login`

---

### Multi-Tenant Architecture

Optilium is designed as a multi-tenant system where company context is derived from the authenticated user's JWT.

The backend contains:

- Tenant context storage
- Tenant context interceptor
- Tenant guards
- Tenant-aware Prisma access
- Company-scoped service methods
- Cross-tenant access protection

The application avoids trusting a client-provided `companyId` for normal authenticated operations.

This allows the same backend to serve multiple companies while keeping operational data scoped to the authenticated tenant.

---

## Database Layer

The backend uses:

- PostgreSQL
- Prisma ORM
- Supabase PostgreSQL
- Prisma migrations
- Seed data for deterministic development environments

The database layer contains operational entities including:

- Companies
- Users
- Drivers
- Trucks
- Loads
- Trips
- Routes
- Driver locations
- ELD snapshots
- Recommendations
- Documents
- Ingestion events
- Factoring-related records
- History and operational state

Prisma is also used for migrations, database generation, seeding, and database development workflows.

---

## ELD & Telemetry

Optilium contains an internal Fake ELD runtime used for deterministic development and testing.

The runtime can simulate:

- Driver locations
- Driving phases
- Pickup and delivery phases
- Duty status
- HOS state
- Telemetry timestamps
- ETA changes
- HOS alerts

The telemetry simulator uses geographic calculations and position interpolation for moving phases.

Stationary phases maintain their position while progressing through the scenario duration.

### HOS Calculation

The `HosCalculatorService` implements the current MVP HOS rules used by the demo runtime, including:

- 11-hour driving limit
- 14-hour shift limit
- 30-minute break requirement
- 10-hour off-duty reset

Generated alert codes include:

- `DRIVING_LIMIT`
- `SHIFT_LIMIT`
- `BREAK_NEEDED`

---

## Ingestion Pipeline

External-style events are processed through a canonical ingestion contract.

Current ingestion flow:

    Incoming Event
          ↓
    IngestionService
          ↓
    Entity Router
          ↓
    Domain Processor
          ↓
    Transactional Database Update

Supported event processing includes:

- `DRIVER_LOCATION`
- `ELD_SNAPSHOT`
- Load-related ingestion

The ingestion system uses `sourceEventId` for idempotency and prevents duplicate event processing.

Driver location and ELD processors update current-state records while preserving historical telemetry.

The ingestion architecture intentionally avoids direct writes from the Fake ELD runtime into domain tables.

---

## Fake Load Board Runtime

The backend includes a Fake Load Board runtime for development before production load-board integrations are available.

It simulates a changing load market using:

- Broker catalog
- Equipment catalog
- Lane templates
- Market generation
- Load fingerprinting
- Runtime state
- Scheduler
- Relevance filtering

The runtime can:

- Bootstrap a demo market
- Generate new load listings
- Run manual market cycles
- Detect duplicate listings
- Pause and resume the runtime
- Reset runtime state
- Expose runtime statistics and debugging information

This allows the matching system and frontend to be tested against a changing load environment without depending on an external load-board API.

---

## Matching & Recommendation Engine

The matching module evaluates available loads against driver and truck context.

The matching pipeline includes:

- Driver availability projection
- Candidate selection
- Load feasibility
- Geographic compatibility
- Vehicle compatibility
- Time-window compatibility
- Recommendation scoring
- Recommendation persistence
- Recommendation reads

### Feasibility

Candidate loads are evaluated against factors such as:

- Vehicle requirements
- Driver availability
- Current location
- Pickup location
- Delivery location
- Deadhead distance
- Time windows
- Operational constraints

Loads that fail feasibility checks are rejected with a reason code.

---

## Recommendation Scoring

Compatible loads are scored before recommendations are persisted.

The system maintains a recommendation breakdown rather than exposing only a single score.

Recommendations contain information such as:

- Rank
- Total score
- Recommendation mode
- Deadhead distance
- Score breakdown
- Load information

The current recommendation modes are:

- `SMART`
- `HOT`

Recommendations are persisted in the database so the frontend does not need to repeat the complete matching calculation on every request.

The runtime can periodically recompute recommendations for active drivers.

---

## Command Center API

The Command Center provides dispatcher-facing APIs for the frontend.

Main endpoints:

- `GET /command-center/eld-overview`
- `GET /command-center/drivers`
- `GET /command-center/drivers/:id`
- `GET /command-center/drivers/:id/recommendations`

### ELD Overview

Provides fleet-level ELD information including:

- Driver status summary
- Time-limit alerts
- Fleet summary information

### Driver List

Supports:

- Search
- Pagination
- Driver information
- Current route information
- ETA
- Truck information

### Driver Details

Provides a combined operational payload containing:

- Driver information
- Active trip information
- Truck context
- Current location
- ETA
- Recommendations
- Earnings information

---

## Action Priority Board

The Action Priority Board exposes dispatcher workflows for acting on recommended loads.

Supported operations include:

- Listing action-priority cases
- Viewing case details
- Booking a load
- Booking and marking broker contact as pending
- Updating case status
- Recording broker contact attempts
- Adding notes

Main API namespace:

`/command-center/action-priority-board`

The backend separates read operations from command/workflow services.

---

## Internal Runtime APIs

Development and operational runtimes are exposed through internal endpoints protected by an internal key.

Examples include:

- Fake ELD bootstrap
- Fake ELD start
- Fake ELD pause
- Fake ELD reset
- Fake ELD status
- Matching recomputation
- Matching runtime status
- Matching feasibility debugging
- Fake Load Board runtime operations
- Canonical ingestion

These endpoints are intended for controlled internal/runtime operations rather than normal frontend access.

---

## API Response & Error Handling

The application uses global NestJS infrastructure for consistent API behavior.

Implemented infrastructure includes:

- Global `ValidationPipe`
- Global exception filter
- Global response envelope interceptor
- Request ID middleware
- Request timing middleware
- Tenant context interceptor

Requests receive an `x-request-id`, which is also exposed through response metadata.

Validation is configured with:

- Whitelisting
- Automatic transformation
- Rejection of non-whitelisted properties

The exception layer also maps known Prisma/database errors into API-level errors.

---

## Redis

Redis is integrated through `ioredis`.

The backend includes a Redis startup probe used to verify Redis connectivity during application startup.

Redis configuration is environment-based through `REDIS_URL`.

---

## API Documentation

The API uses:

- `@nestjs/swagger`
- Swagger UI
- OpenAPI documentation

In development, Swagger is available at:

`http://localhost:3000/docs`

Swagger supports:

- Bearer JWT authentication
- Internal API key authentication
- Controller and endpoint documentation
- Request/response schemas

Swagger is disabled by default in production and test environments unless explicitly enabled.

---

## Health & Readiness

The backend exposes health-related endpoints for application and dependency status.

Main endpoint:

`GET /health`

The health layer checks application dependencies including:

- PostgreSQL
- Redis

---

## API Contract

Current public API areas include:

### Authentication

`POST /auth/login`

### User

`GET /users/me`

### Company

`GET /companies/me`

### Health

`GET /health`

### Ingestion

`POST /internal/ingestion/events`

### Command Center

`GET /command-center/eld-overview`

`GET /command-center/drivers`

`GET /command-center/drivers/:id`

`GET /command-center/drivers/:id/recommendations`

### Matching

`POST /internal/matching/runtime/recompute-all`

`POST /internal/matching/runtime/recompute-driver/:driverId`

`GET /internal/matching/runtime/status`

`GET /internal/matching/drivers/:driverId/recommendations`

`GET /internal/matching/drivers/:driverId/feasibility-debug`

### Action Priority Board

`GET /command-center/action-priority-board`

`GET /command-center/action-priority-board/:caseId`

`POST /command-center/action-priority-board/book`

`POST /command-center/action-priority-board/book-and-contact`

`PATCH /command-center/action-priority-board/:caseId/status`

`POST /command-center/action-priority-board/:caseId/contact-attempt`

`POST /command-center/action-priority-board/:caseId/notes`

---

## Project Structure

    api/
    ├── src/
    │   ├── common/
    │   │   ├── context/
    │   │   ├── decorators/
    │   │   ├── filters/
    │   │   ├── guards/
    │   │   ├── infrastructure/
    │   │   ├── interceptors/
    │   │   └── middleware/
    │   │
    │   ├── config/
    │   │
    │   ├── modules/
    │   │   ├── action-priority/
    │   │   ├── auth/
    │   │   ├── command-center/
    │   │   ├── companies/
    │   │   ├── database/
    │   │   ├── demo/
    │   │   ├── fake-eld/
    │   │   ├── fake-loadboard/
    │   │   ├── health/
    │   │   ├── ingestion/
    │   │   ├── matching/
    │   │   ├── tenants/
    │   │   └── users/
    │   │
    │   └── prisma/
    │
    ├── nest-cli.json
    ├── package.json
    └── tsconfig.json

---

## Tech Stack

### Backend

- Node.js
- TypeScript
- NestJS 11
- Express

### Database

- PostgreSQL
- Supabase
- Prisma ORM

### Authentication & Security

- JWT
- Passport
- bcrypt
- Tenant-scoped authorization
- Internal API key protection
- Input validation

### Infrastructure

- Redis
- ioredis
- Environment-based configuration

### API & Tooling

- REST API
- OpenAPI / Swagger
- Jest
- ESLint
- Prisma migrations
- Prisma seed

---

## Testing

The project contains unit tests across important domain and infrastructure services.

Test coverage includes areas such as:

- Authentication/configuration
- Exception handling
- Ingestion
- ELD calculations
- Telemetry calculations
- Fake Load Board state
- Load generation
- Matching feasibility
- Recommendation scoring
- Recommendation persistence
- Command Center services
- Action Priority Board services

Available commands:

`npm run test`

`npm run test:watch`

`npm run test:cov`

`npm run test:e2e`

---

## Local Development

Prerequisites:

- Node.js 20+
- Supabase/PostgreSQL database
- Redis instance

Install dependencies:

`npm install`

Generate Prisma client:

`npm run api:prisma:generate`

Apply migrations:

`npm run api:prisma:migrate`

Seed the database:

`npm run api:prisma:seed`

Start the API in development:

`npm run api:dev`

Build the backend:

`npm run api:build`

Run lint checks:

`npm run api:lint:check`

---

## Environment

The project uses environment variables for configuration.

Important configuration areas include:

- PostgreSQL connection
- Direct database connection for migrations
- Redis connection
- JWT configuration
- Internal ingestion key
- CORS configuration
- Swagger configuration
- Command Center feature flags
- Matching/runtime configuration
- ELD alert thresholds

See `.env.example` for the project-specific environment configuration.

---

## Development Approach

The backend is developed as a modular business application rather than a collection of isolated CRUD endpoints.

The implementation focuses on:

- Clear domain boundaries
- Tenant isolation
- Reusable services
- Internal contracts
- Idempotent event processing
- Persisted recommendation results
- Testable business logic
- Controlled external integrations
- Explicit API contracts
- Operational observability

AI-assisted development tools such as Cursor are used during implementation, while architecture, code structure, debugging, testing, and final implementation decisions are reviewed manually.

---

## Development Status

🚧 **Work in Progress**

The backend is actively being expanded as the Optilium platform develops.

Current implementation includes the core API foundation, authentication, tenant-aware data access, ELD/telemetry simulation and ingestion, Fake Load Board runtime, matching and recommendation services, Command Center APIs, and Action Priority Board workflows.

Production external integrations and additional operational functionality are being introduced incrementally.
