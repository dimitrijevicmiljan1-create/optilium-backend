-- Fix: Prisma migration 20260427 dropped DB defaults for loads.id.
-- The ingestion path that uses the SQL function `upsert_load_by_dedup` inserts rows via SQL
-- and relied on the DB default for `loads.id`. Ensure the function always supplies an id.

CREATE OR REPLACE FUNCTION upsert_load_by_dedup(
  p_company_id uuid,
  p_dedup_key text,
  p_payload jsonb,
  p_external_ref text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_origin text DEFAULT NULL,
  p_destination text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_company_id IS NULL THEN
    RAISE EXCEPTION 'p_company_id is required';
  END IF;
  IF p_dedup_key IS NULL OR btrim(p_dedup_key) = '' THEN
    RAISE EXCEPTION 'p_dedup_key is required';
  END IF;

  INSERT INTO loads (
    id, company_id, dedup_key, external_ref, status, origin, destination, payload, updated_at
  ) VALUES (
    gen_random_uuid(),
    p_company_id, p_dedup_key, p_external_ref,
    COALESCE(p_status, 'UPDATED'), p_origin, p_destination, p_payload, NOW()
  )
  ON CONFLICT (company_id, dedup_key) WHERE (dedup_key IS NOT NULL) DO UPDATE SET
    external_ref = COALESCE(EXCLUDED.external_ref, loads.external_ref),
    status = COALESCE(EXCLUDED.status, loads.status),
    origin = COALESCE(EXCLUDED.origin, loads.origin),
    destination = COALESCE(EXCLUDED.destination, loads.destination),
    payload = COALESCE(EXCLUDED.payload, loads.payload),
    updated_at = NOW()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

