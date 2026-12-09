-- Row-level security policies call private.has_role(auth.uid(), ...) as the
-- signed-in (or anonymous) user. 20260628172717 created the private schema
-- without granting it to those roles, so on a fresh database every policy
-- check failed with "permission denied for function has_role".
-- The private schema is not exposed through the Data API, so this does not
-- make has_role callable over the API. Re-runnable (GRANT is idempotent).
GRANT USAGE ON SCHEMA private TO authenticated, anon;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, anon;
