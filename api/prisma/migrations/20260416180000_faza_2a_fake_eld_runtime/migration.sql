-- Phase 2A: Fake ELD runtime schema (telemetry + persisted runtime state).
-- Trip ETA column is renamed in-place (no data loss).

-- CreateEnum
CREATE TYPE "EldDutyStatus" AS ENUM ('DRIVING', 'ON_DUTY', 'OFF_DUTY', 'SLEEPER', 'BREAK');

-- CreateEnum
CREATE TYPE "FakeEldRuntimeStatus" AS ENUM ('BOOTSTRAPPED', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "FakeEldRuntimePhase" AS ENUM ('IDLE', 'TO_PICKUP', 'AT_PICKUP', 'TO_DELIVERY', 'AT_DELIVERY', 'BREAK', 'OFF_DUTY', 'SLEEPER');

-- CreateEnum
CREATE TYPE "TelemetryAlertCode" AS ENUM ('DRIVING_LIMIT', 'SHIFT_LIMIT', 'BREAK_NEEDED');

-- Trips: preserve existing ETA values
ALTER TABLE "trips" RENAME COLUMN "eta" TO "eta_at";

ALTER TABLE "trips" ADD COLUMN "external_ref" TEXT,
ADD COLUMN "next_stop_type" TEXT,
ADD COLUMN "next_stop_label" TEXT,
ADD COLUMN "current_phase" "FakeEldRuntimePhase";

CREATE INDEX "trips_company_id_external_ref_idx" ON "trips"("company_id", "external_ref");

-- Loads
ALTER TABLE "loads" ADD COLUMN "origin_lat" DECIMAL(10,7),
ADD COLUMN "origin_lng" DECIMAL(10,7),
ADD COLUMN "destination_lat" DECIMAL(10,7),
ADD COLUMN "destination_lng" DECIMAL(10,7);

-- Drivers
ALTER TABLE "drivers" ADD COLUMN "external_ref" TEXT,
ADD COLUMN "current_duty_status" "EldDutyStatus",
ADD COLUMN "last_telemetry_at" TIMESTAMP(3);

CREATE INDEX "drivers_company_id_external_ref_idx" ON "drivers"("company_id", "external_ref");

CREATE UNIQUE INDEX "drivers_email_key" ON "drivers"("email");

-- Replace Phase 1A placeholder telemetry tables
DROP TABLE IF EXISTS "driver_locations";
DROP TABLE IF EXISTS "eld_snapshots";

-- CreateTable
CREATE TABLE "driver_locations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "trip_id" UUID,
    "source_system" TEXT NOT NULL,
    "source_event_id" TEXT,
    "lat" DECIMAL(10,7) NOT NULL,
    "lng" DECIMAL(10,7) NOT NULL,
    "city" TEXT,
    "state_code" TEXT,
    "speed_mph" INTEGER,
    "heading_deg" INTEGER,
    "remaining_miles" DECIMAL(12,4),
    "eta_minutes" INTEGER,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eld_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "trip_id" UUID,
    "source_system" TEXT NOT NULL,
    "source_event_id" TEXT,
    "duty_status" "EldDutyStatus" NOT NULL,
    "drive_minutes_remaining" INTEGER NOT NULL,
    "shift_minutes_remaining" INTEGER NOT NULL,
    "break_minutes_remaining" INTEGER NOT NULL,
    "alert_codes" "TelemetryAlertCode"[] NOT NULL DEFAULT ARRAY[]::"TelemetryAlertCode"[],
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eld_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fake_eld_runtime_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "trip_id" UUID,
    "scenario_key" TEXT NOT NULL,
    "status" "FakeEldRuntimeStatus" NOT NULL DEFAULT 'BOOTSTRAPPED',
    "phase" "FakeEldRuntimePhase" NOT NULL DEFAULT 'IDLE',
    "leg_index" INTEGER NOT NULL DEFAULT 0,
    "leg_started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "current_lat" DECIMAL(10,7) NOT NULL,
    "current_lng" DECIMAL(10,7) NOT NULL,
    "target_lat" DECIMAL(10,7),
    "target_lng" DECIMAL(10,7),
    "current_city" TEXT,
    "target_label" TEXT,
    "speed_mph" INTEGER NOT NULL DEFAULT 0,
    "remaining_miles" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "eta_at" TIMESTAMP(3),
    "last_tick_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "drive_minutes_remaining" INTEGER NOT NULL DEFAULT 660,
    "shift_minutes_remaining" INTEGER NOT NULL DEFAULT 840,
    "break_minutes_remaining" INTEGER NOT NULL DEFAULT 480,
    "break_accumulator_minutes" INTEGER NOT NULL DEFAULT 0,
    "off_duty_accumulator_minutes" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fake_eld_runtime_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "driver_locations_company_id_driver_id_occurred_at_idx" ON "driver_locations"("company_id", "driver_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "driver_locations_source_event_id_idx" ON "driver_locations"("source_event_id");

-- CreateIndex
CREATE INDEX "eld_snapshots_company_id_driver_id_occurred_at_idx" ON "eld_snapshots"("company_id", "driver_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "eld_snapshots_source_event_id_idx" ON "eld_snapshots"("source_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "fake_eld_runtime_states_driver_id_key" ON "fake_eld_runtime_states"("driver_id");

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eld_snapshots" ADD CONSTRAINT "eld_snapshots_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eld_snapshots" ADD CONSTRAINT "eld_snapshots_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eld_snapshots" ADD CONSTRAINT "eld_snapshots_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fake_eld_runtime_states" ADD CONSTRAINT "fake_eld_runtime_states_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fake_eld_runtime_states" ADD CONSTRAINT "fake_eld_runtime_states_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fake_eld_runtime_states" ADD CONSTRAINT "fake_eld_runtime_states_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- -----------------------------
-- RLS (match 20260407120000_rls_enforcement_strict)
-- -----------------------------
ALTER TABLE public.driver_locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS driver_locations_tenant_select ON public.driver_locations;
DROP POLICY IF EXISTS driver_locations_tenant_write ON public.driver_locations;
CREATE POLICY driver_locations_tenant_select ON public.driver_locations FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY driver_locations_tenant_write ON public.driver_locations FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

ALTER TABLE public.eld_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS eld_snapshots_tenant_select ON public.eld_snapshots;
DROP POLICY IF EXISTS eld_snapshots_tenant_write ON public.eld_snapshots;
CREATE POLICY eld_snapshots_tenant_select ON public.eld_snapshots FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY eld_snapshots_tenant_write ON public.eld_snapshots FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

ALTER TABLE public.fake_eld_runtime_states ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fake_eld_runtime_states_tenant_select ON public.fake_eld_runtime_states;
DROP POLICY IF EXISTS fake_eld_runtime_states_tenant_write ON public.fake_eld_runtime_states;
CREATE POLICY fake_eld_runtime_states_tenant_select ON public.fake_eld_runtime_states FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY fake_eld_runtime_states_tenant_write ON public.fake_eld_runtime_states FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);
