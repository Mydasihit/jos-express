-- Release unpaid holds every 5 minutes, even when nobody opens a page,
-- so the 8pm driver list and seat counts are always clean.
-- Re-runnable: cron.schedule with a job name replaces the existing job.
CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'pilot-expire-holds',
      '*/5 * * * *',
      $job$select public.pilot_expire_reservations(60)$job$
    );
  ELSE
    RAISE NOTICE 'pg_cron not installed; holds are released on page loads only.';
  END IF;
END
$$;
