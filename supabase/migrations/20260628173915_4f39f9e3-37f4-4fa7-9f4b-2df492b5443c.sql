
DROP FUNCTION IF EXISTS public.get_park_contact(uuid);

CREATE OR REPLACE FUNCTION private.get_park_contact(_park_id uuid)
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

REVOKE EXECUTE ON FUNCTION private.get_park_contact(uuid) FROM PUBLIC;
