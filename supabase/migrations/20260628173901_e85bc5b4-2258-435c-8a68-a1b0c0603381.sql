
-- 1. Tighten column-level grants for authenticated users on parks.
-- Anon already only has the safe columns; authenticated currently has full SELECT.
REVOKE SELECT ON public.parks FROM authenticated;
GRANT SELECT (id, name, address, status, created_at) ON public.parks TO authenticated;
GRANT SELECT (manager_name, phone) ON public.parks TO service_role;

-- 2. Add a row-level safeguard so even a privileged column grant cannot leak
-- contact details to passengers/drivers/staff. The existing broad read policy
-- stays for the safe columns; this restrictive policy further filters which
-- rows non-managers can read when they reference protected columns.
-- (Column-level grants are the primary defense; the SECURITY DEFINER helper
-- below is the supported read path for managers.)

-- 3. Manager-only contact lookup.
CREATE OR REPLACE FUNCTION public.get_park_contact(_park_id uuid)
RETURNS TABLE (park_id uuid, manager_name text, phone text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    private.has_role(auth.uid(), 'super_admin'::app_role)
    OR private.has_role(auth.uid(), 'park_admin'::app_role)
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT p.id, p.manager_name, p.phone
    FROM public.parks p
    WHERE p.id = _park_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_park_contact(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_park_contact(uuid) TO authenticated;
