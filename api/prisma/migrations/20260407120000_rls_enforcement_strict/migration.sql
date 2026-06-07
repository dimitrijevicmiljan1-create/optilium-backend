-- Strict tenant isolation enforcement (Implementation Spec §3).
--
-- IMPORTANT:
-- - This migration defines RLS policies that rely on a per-transaction GUC:
--     SET LOCAL optilium.company_id = '<company_uuid>';
-- - Runtime connections should use a dedicated role (e.g. `optilium_app`) that does NOT bypass RLS.
-- - Migrations still run via DIRECT_URL (owner/migration role). Creating roles may require manual SQL in Supabase.
--
-- This repo previously enabled RLS without policies. This migration adds the missing policy layer.

-- -----------------------------
-- Helper functions (SECURITY DEFINER)
-- -----------------------------
-- These functions are used only to bootstrap tenant context in flows where the tenant is not yet set
-- (e.g. internal ingestion resolving companySlug, login resolving user by email).
-- They should be callable by the runtime role, but owned by a role that can read the underlying tables.

CREATE OR REPLACE FUNCTION public.resolve_company_id_by_slug(p_slug text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.companies WHERE slug = p_slug LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_user_for_login(p_email text)
RETURNS TABLE(
  id uuid,
  company_id uuid,
  email text,
  password_hash text,
  role public."UserRole",
  status public."UserStatus"
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.company_id, u.email, u.password_hash, u.role, u.status
  FROM public.users u
  WHERE lower(u.email) = lower(btrim(p_email))
  LIMIT 1;
$$;

-- NOTE: GRANT EXECUTE on the functions above to your runtime role (e.g. optilium_app)
-- should be done either here (if role exists) or in the runbook/manual SQL step.

-- -----------------------------
-- RLS policies
-- -----------------------------
-- Convention: current_setting('optilium.company_id', true) returns NULL when not set.

-- companies (no company_id column): treat companies.id as the tenant identifier.
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS companies_tenant_select ON public.companies;
DROP POLICY IF EXISTS companies_tenant_write ON public.companies;
CREATE POLICY companies_tenant_select ON public.companies
  FOR SELECT
  USING (id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY companies_tenant_write ON public.companies
  FOR ALL
  USING (id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (id = current_setting('optilium.company_id', true)::uuid);

-- users (company_id nullable in schema history; policies enforce tenant match).
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS users_tenant_select ON public.users;
DROP POLICY IF EXISTS users_tenant_write ON public.users;
CREATE POLICY users_tenant_select ON public.users
  FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY users_tenant_write ON public.users
  FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- Generic helper macro (manual duplication below): company-scoped tables
-- drivers
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS drivers_tenant_select ON public.drivers;
DROP POLICY IF EXISTS drivers_tenant_write ON public.drivers;
CREATE POLICY drivers_tenant_select ON public.drivers FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY drivers_tenant_write ON public.drivers FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- trucks
ALTER TABLE public.trucks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trucks_tenant_select ON public.trucks;
DROP POLICY IF EXISTS trucks_tenant_write ON public.trucks;
CREATE POLICY trucks_tenant_select ON public.trucks FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY trucks_tenant_write ON public.trucks FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- loads
ALTER TABLE public.loads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS loads_tenant_select ON public.loads;
DROP POLICY IF EXISTS loads_tenant_write ON public.loads;
CREATE POLICY loads_tenant_select ON public.loads FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY loads_tenant_write ON public.loads FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- trips
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trips_tenant_select ON public.trips;
DROP POLICY IF EXISTS trips_tenant_write ON public.trips;
CREATE POLICY trips_tenant_select ON public.trips FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY trips_tenant_write ON public.trips FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS conversations_tenant_select ON public.conversations;
DROP POLICY IF EXISTS conversations_tenant_write ON public.conversations;
CREATE POLICY conversations_tenant_select ON public.conversations FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY conversations_tenant_write ON public.conversations FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- messages
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS messages_tenant_select ON public.messages;
DROP POLICY IF EXISTS messages_tenant_write ON public.messages;
CREATE POLICY messages_tenant_select ON public.messages FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY messages_tenant_write ON public.messages FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- documents
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS documents_tenant_select ON public.documents;
DROP POLICY IF EXISTS documents_tenant_write ON public.documents;
CREATE POLICY documents_tenant_select ON public.documents FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY documents_tenant_write ON public.documents FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- driver_locations
ALTER TABLE public.driver_locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS driver_locations_tenant_select ON public.driver_locations;
DROP POLICY IF EXISTS driver_locations_tenant_write ON public.driver_locations;
CREATE POLICY driver_locations_tenant_select ON public.driver_locations FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY driver_locations_tenant_write ON public.driver_locations FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- eld_snapshots
ALTER TABLE public.eld_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS eld_snapshots_tenant_select ON public.eld_snapshots;
DROP POLICY IF EXISTS eld_snapshots_tenant_write ON public.eld_snapshots;
CREATE POLICY eld_snapshots_tenant_select ON public.eld_snapshots FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY eld_snapshots_tenant_write ON public.eld_snapshots FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

-- ingestion_events (company_id nullable but policy requires match)
ALTER TABLE public.ingestion_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ingestion_events_tenant_select ON public.ingestion_events;
DROP POLICY IF EXISTS ingestion_events_tenant_write ON public.ingestion_events;
CREATE POLICY ingestion_events_tenant_select ON public.ingestion_events FOR SELECT
  USING (company_id = current_setting('optilium.company_id', true)::uuid);
CREATE POLICY ingestion_events_tenant_write ON public.ingestion_events FOR ALL
  USING (company_id = current_setting('optilium.company_id', true)::uuid)
  WITH CHECK (company_id = current_setting('optilium.company_id', true)::uuid);

