-- Phase 2B: Broker model, FakeLoadboardRuntimeState, Load market fields

-- MarketStatus enum
CREATE TYPE "MarketStatus" AS ENUM ('OPEN', 'EXPIRED', 'REMOVED');

-- Broker table (global demo brokers; companyId nullable)
CREATE TABLE "brokers" (
    "id"                    UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id"            UUID,
    "name"                  TEXT NOT NULL,
    "mc_number"             TEXT,
    "email"                 TEXT NOT NULL,
    "phone"                 TEXT NOT NULL,
    "rating"                DECIMAL(3,2),
    "avg_response_minutes"  INTEGER,
    "created_at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"            TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brokers_pkey" PRIMARY KEY ("id")
);

-- FakeLoadboardRuntimeState table
CREATE TABLE "fake_loadboard_runtime_states" (
    "id"                          UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id"                  UUID,
    "runtime_key"                 TEXT NOT NULL,
    "is_enabled"                  BOOLEAN NOT NULL DEFAULT true,
    "is_paused"                   BOOLEAN NOT NULL DEFAULT false,
    "last_cycle_started_at"       TIMESTAMP(3),
    "last_cycle_finished_at"      TIMESTAMP(3),
    "last_cycle_generated_count"  INTEGER NOT NULL DEFAULT 0,
    "last_cycle_inserted_count"   INTEGER NOT NULL DEFAULT 0,
    "last_cycle_updated_count"    INTEGER NOT NULL DEFAULT 0,
    "last_cycle_dedup_count"      INTEGER NOT NULL DEFAULT 0,
    "last_error"                  TEXT,
    "created_at"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"                  TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fake_loadboard_runtime_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fake_loadboard_runtime_states_runtime_key_key"
    ON "fake_loadboard_runtime_states"("runtime_key");

-- Extend loads table with market fields
ALTER TABLE "loads"
    ADD COLUMN "fingerprint"          TEXT,
    ADD COLUMN "source_system"        TEXT,
    ADD COLUMN "source_listing_id"    TEXT,
    ADD COLUMN "broker_id"            UUID,
    ADD COLUMN "market_status"        "MarketStatus",
    ADD COLUMN "equipment_type"       TEXT,
    ADD COLUMN "weight_lb"            INTEGER,
    ADD COLUMN "distance_miles"       INTEGER,
    ADD COLUMN "rate_usd"             DECIMAL(10,2),
    ADD COLUMN "rate_per_mile_usd"    DECIMAL(6,4),
    ADD COLUMN "pickup_window_start"  TIMESTAMP(3),
    ADD COLUMN "pickup_window_end"    TIMESTAMP(3),
    ADD COLUMN "expires_at"           TIMESTAMP(3);

-- FK: loads.broker_id → brokers.id
ALTER TABLE "loads"
    ADD CONSTRAINT "loads_broker_id_fkey"
    FOREIGN KEY ("broker_id") REFERENCES "brokers"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Additional indices on loads
CREATE INDEX "loads_company_id_fingerprint_idx"
    ON "loads"("company_id", "fingerprint");

CREATE INDEX "loads_company_id_source_listing_id_idx"
    ON "loads"("company_id", "source_listing_id");
