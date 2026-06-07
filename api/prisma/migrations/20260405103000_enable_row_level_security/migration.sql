-- Row-level security on tenant-scoped tables (PDF: shared DB, tenant isolation).
-- Tables are owned by the migration role (typically `postgres` on Supabase); without FORCE ROW LEVEL SECURITY,
-- the owner bypasses RLS while connections stay functional for Prisma.
-- Additional restrictive policies for non-owner roles can be added in a later migration.

ALTER TABLE "companies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "drivers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trucks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trips" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "driver_locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "eld_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ingestion_events" ENABLE ROW LEVEL SECURITY;
