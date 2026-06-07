-- CreateEnum
CREATE TYPE "ContactStatus" AS ENUM ('NOT_CONTACTED', 'CONTACT_PENDING', 'CONTACTED', 'FOLLOW_UP_REQUIRED');

-- CreateEnum
CREATE TYPE "BrokerReplyStatus" AS ENUM ('NONE', 'REPLIED', 'WAITING_ON_RATE', 'WAITING_ON_CONFIRMATION');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('NONE', 'BOOK_REQUESTED', 'NEGOTIATING', 'BOOKED', 'LOST', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BoardCaseStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CaseSource" AS ENUM ('BOOK_FROM_RECOMMENDATION', 'BOOK_AND_CONTACT_FROM_RECOMMENDATION', 'MANUAL_BOARD');

-- CreateEnum
CREATE TYPE "PriorityBucket" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- AlterTable
ALTER TABLE "brokers" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "companies" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "conversations" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "documents" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "driver_load_recommendations" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "driver_locations" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "drivers" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "eld_snapshots" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "alert_codes" DROP DEFAULT;

-- AlterTable
ALTER TABLE "fake_eld_runtime_states" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "fake_loadboard_runtime_states" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ingestion_events" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "loads" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "messages" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "trips" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "trucks" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "load_negotiation_cases" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "load_id" UUID NOT NULL,
    "driver_id" UUID,
    "dispatcher_user_id" UUID,
    "case_status" "BoardCaseStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" "CaseSource" NOT NULL,
    "priority_score" INTEGER NOT NULL DEFAULT 0,
    "priority_bucket" "PriorityBucket" NOT NULL DEFAULT 'LOW',
    "priority_reason" TEXT,
    "contact_status" "ContactStatus" NOT NULL DEFAULT 'NOT_CONTACTED',
    "broker_reply_status" "BrokerReplyStatus" NOT NULL DEFAULT 'NONE',
    "booking_status" "BookingStatus" NOT NULL DEFAULT 'NONE',
    "contact_attempts_count" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "last_contact_at" TIMESTAMP(3),
    "last_broker_reply_at" TIMESTAMP(3),
    "booked_at" TIMESTAMP(3),
    "recommended_action" TEXT,
    "rate_direction" TEXT,
    "booking_window_label" TEXT,
    "rate_increase_probability" TEXT,
    "negotiation_min_usd" DECIMAL(10,2),
    "negotiation_max_usd" DECIMAL(10,2),
    "created_from_mode" "RecommendationMode",
    "created_from_recommendation_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "load_negotiation_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "load_negotiation_events" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "event_type" TEXT NOT NULL,
    "payload_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "load_negotiation_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "load_negotiation_cases_company_id_case_status_idx" ON "load_negotiation_cases"("company_id", "case_status");

-- CreateIndex
CREATE INDEX "load_negotiation_cases_company_id_priority_score_idx" ON "load_negotiation_cases"("company_id", "priority_score" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "load_negotiation_cases_company_id_load_id_key" ON "load_negotiation_cases"("company_id", "load_id");

-- CreateIndex
CREATE INDEX "load_negotiation_events_case_id_created_at_idx" ON "load_negotiation_events"("case_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "load_negotiation_cases" ADD CONSTRAINT "load_negotiation_cases_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "load_negotiation_cases" ADD CONSTRAINT "load_negotiation_cases_load_id_fkey" FOREIGN KEY ("load_id") REFERENCES "loads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "load_negotiation_cases" ADD CONSTRAINT "load_negotiation_cases_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "load_negotiation_cases" ADD CONSTRAINT "load_negotiation_cases_dispatcher_user_id_fkey" FOREIGN KEY ("dispatcher_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "load_negotiation_events" ADD CONSTRAINT "load_negotiation_events_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "load_negotiation_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "driver_load_recommendations_company_driver_mode_load_idx" RENAME TO "driver_load_recommendations_company_id_driver_id_mode_load__idx";

-- RenameIndex
ALTER INDEX "driver_load_recommendations_company_driver_mode_rank_key" RENAME TO "driver_load_recommendations_company_id_driver_id_mode_rank_key";
