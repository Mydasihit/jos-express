
-- 1) Parks: anon can only read non-sensitive columns
REVOKE SELECT ON public.parks FROM anon;
GRANT SELECT (id, name, address, status, created_at) ON public.parks TO anon;

-- 2) Move has_role helper to a private schema
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO postgres, service_role;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;
REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC;

-- Rewrite all policies that reference public.has_role to use private.has_role
DO $$
DECLARE
  r RECORD;
  cmd TEXT;
  newqual TEXT;
  newwc TEXT;
BEGIN
  FOR r IN
    SELECT n.nspname AS schema, c.relname AS table_name, p.polname,
           pg_get_expr(p.polqual, p.polrelid) AS qual,
           pg_get_expr(p.polwithcheck, p.polrelid) AS wc,
           p.polcmd::text AS polcmd,
           array_to_string(ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY(p.polroles)), ',') AS roles
    FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND (pg_get_expr(p.polqual, p.polrelid) ILIKE '%has_role(%'
           OR pg_get_expr(p.polwithcheck, p.polrelid) ILIKE '%has_role(%')
  LOOP
    newqual := regexp_replace(coalesce(r.qual, ''), '(^|[^.\w])has_role\(', '\1private.has_role(', 'g');
    newwc := regexp_replace(coalesce(r.wc, ''), '(^|[^.\w])has_role\(', '\1private.has_role(', 'g');
    cmd := CASE r.polcmd WHEN 'r' THEN 'SELECT' WHEN 'a' THEN 'INSERT' WHEN 'w' THEN 'UPDATE' WHEN 'd' THEN 'DELETE' WHEN '*' THEN 'ALL' END;
    EXECUTE format('DROP POLICY %I ON %I.%I', r.polname, r.schema, r.table_name);
    IF cmd = 'INSERT' THEN
      EXECUTE format('CREATE POLICY %I ON %I.%I FOR INSERT TO %s WITH CHECK (%s)',
        r.polname, r.schema, r.table_name, r.roles, newwc);
    ELSIF cmd = 'UPDATE' THEN
      EXECUTE format('CREATE POLICY %I ON %I.%I FOR UPDATE TO %s USING (%s)%s',
        r.polname, r.schema, r.table_name, r.roles, newqual,
        CASE WHEN newwc <> '' THEN ' WITH CHECK ('||newwc||')' ELSE '' END);
    ELSIF cmd = 'ALL' THEN
      EXECUTE format('CREATE POLICY %I ON %I.%I FOR ALL TO %s USING (%s)%s',
        r.polname, r.schema, r.table_name, r.roles, newqual,
        CASE WHEN newwc <> '' THEN ' WITH CHECK ('||newwc||')' ELSE '' END);
    ELSE
      EXECUTE format('CREATE POLICY %I ON %I.%I FOR %s TO %s USING (%s)',
        r.polname, r.schema, r.table_name, cmd, r.roles, newqual);
    END IF;
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);

-- 3) Drivers: only admins may create driver rows
DROP POLICY IF EXISTS "drivers self insert" ON public.drivers;
CREATE POLICY "drivers admin insert" ON public.drivers
  FOR INSERT TO authenticated
  WITH CHECK (
    private.has_role(auth.uid(), 'park_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  );
