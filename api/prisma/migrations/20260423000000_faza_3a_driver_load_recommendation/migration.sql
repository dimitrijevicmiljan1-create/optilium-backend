-- Faza 3A: Matching i Feasibility Engine
-- Novi enumi i DriverLoadRecommendation tabela

-- CreateEnum
CREATE TYPE "RecommendationMode" AS ENUM ('SMART', 'HOT');

-- CreateEnum
CREATE TYPE "EffectiveLocationType" AS ENUM ('CURRENT', 'PROJECTED');

-- CreateTable
CREATE TABLE "driver_load_recommendations" (
    "id"                         UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id"                 UUID NOT NULL,
    "driver_id"                  UUID NOT NULL,
    "load_id"                    UUID NOT NULL,
    "mode"                       "RecommendationMode" NOT NULL,
    "rank"                       INTEGER NOT NULL,
    "total_score"                DECIMAL(6,2) NOT NULL,
    "feasibility_status"         TEXT NOT NULL,
    "feasibility_reason"         TEXT,
    "effective_location_type"    "EffectiveLocationType" NOT NULL,
    "effective_lat"              DECIMAL(10,7) NOT NULL,
    "effective_lng"              DECIMAL(10,7) NOT NULL,
    "available_at"               TIMESTAMP(3) NOT NULL,
    "deadhead_miles"             DECIMAL(8,2) NOT NULL,
    "deadhead_minutes"           INTEGER NOT NULL,
    "linehaul_minutes"           INTEGER NOT NULL,
    "pickup_slack_minutes"       INTEGER NOT NULL,
    "hos_drive_remaining_minutes" INTEGER NOT NULL,
    "hos_shift_remaining_minutes" INTEGER NOT NULL,
    "score_breakdown"            JSONB NOT NULL,
    "computed_at"                TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at"                 TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_load_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex (unique rank per driver+mode)
CREATE UNIQUE INDEX "driver_load_recommendations_company_driver_mode_rank_key"
    ON "driver_load_recommendations"("company_id", "driver_id", "mode", "rank");

-- CreateIndex
CREATE INDEX "driver_load_recommendations_company_driver_mode_load_idx"
    ON "driver_load_recommendations"("company_id", "driver_id", "mode", "load_id");

-- AddForeignKey
ALTER TABLE "driver_load_recommendations"
    ADD CONSTRAINT "driver_load_recommendations_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "driver_load_recommendations"
    ADD CONSTRAINT "driver_load_recommendations_driver_id_fkey"
    FOREIGN KEY ("driver_id") REFERENCES "drivers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "driver_load_recommendations"
    ADD CONSTRAINT "driver_load_recommendations_load_id_fkey"
    FOREIGN KEY ("load_id") REFERENCES "loads"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
