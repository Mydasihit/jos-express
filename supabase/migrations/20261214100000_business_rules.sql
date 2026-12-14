-- V1 phase 1: business rules move out of code into one settings row, and
-- routes get their own defaults. Seeded with the pilot values, so nothing
-- changes until an admin edits them. Re-runnable.

-- 1. Business rules (single row, id = 1) -----------------------------------
CREATE TABLE IF NOT EXISTS public.business_rules (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hold_minutes integer NOT NULL DEFAULT 60 CHECK (hold_minutes BETWEEN 5 AND 1440),
  booking_cutoff_days_before smallint NOT NULL DEFAULT 1 CHECK (booking_cutoff_days_before BETWEEN 0 AND 7),
  booking_cutoff_time time NOT NULL DEFAULT '20:00',
  departure_window_minutes integer NOT NULL DEFAULT 30 CHECK (departure_window_minutes BETWEEN 0 AND 240),
  default_capacity integer NOT NULL DEFAULT 4 CHECK (default_capacity BETWEEN 1 AND 100),
  default_fare integer NOT NULL DEFAULT 21500 CHECK (default_fare BETWEEN 0 AND 1000000),
  default_booking_fee integer NOT NULL DEFAULT 500 CHECK (default_booking_fee BETWEEN 0 AND 100000),
  payout_per_seat integer NOT NULL DEFAULT 17000 CHECK (payout_per_seat BETWEEN 0 AND 1000000),
  guarantee_reserve integer NOT NULL DEFAULT 150000 CHECK (guarantee_reserve BETWEEN 0 AND 100000000),
  schedule_days_ahead integer NOT NULL DEFAULT 14 CHECK (schedule_days_ahead BETWEEN 1 AND 90),
  bank_name text NOT NULL DEFAULT 'UBA',
  bank_account_name text NOT NULL DEFAULT 'YARIES DIGITAL LABS',
  bank_account_number text NOT NULL DEFAULT '1031839199',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.business_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Server-only: read and written with the service role after a role check.
ALTER TABLE public.business_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_rules FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.business_rules_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS business_rules_touch ON public.business_rules;
CREATE TRIGGER business_rules_touch BEFORE UPDATE ON public.business_rules
  FOR EACH ROW EXECUTE FUNCTION public.business_rules_touch();

-- 2. Route defaults ---------------------------------------------------------
-- booking_fee NULL means "use the business default".
ALTER TABLE public.routes ADD COLUMN IF NOT EXISTS booking_fee integer
  CHECK (booking_fee IS NULL OR booking_fee BETWEEN 0 AND 100000);
ALTER TABLE public.routes ADD COLUMN IF NOT EXISTS default_dropoff text;

-- 3. Booking cut-off follows the rules (only for trips created or moved from
--    now on; existing trips keep the cut-off they were given).
CREATE OR REPLACE FUNCTION public.set_trip_cutoff()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  d smallint := 1;
  t time := '20:00';
BEGIN
  IF NEW.booking_cutoff_at IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.depart_at IS DISTINCT FROM OLD.depart_at
         AND NEW.booking_cutoff_at IS NOT DISTINCT FROM OLD.booking_cutoff_at) THEN
    SELECT booking_cutoff_days_before, booking_cutoff_time INTO d, t
      FROM public.business_rules WHERE id = 1;
    NEW.booking_cutoff_at :=
      ((date_trunc('day', NEW.depart_at AT TIME ZONE 'Africa/Lagos')
          - make_interval(days => coalesce(d, 1)) + coalesce(t, '20:00'::time))
        AT TIME ZONE 'Africa/Lagos');
    -- Never after departure (e.g. a same-day cut-off later than the car).
    IF NEW.booking_cutoff_at > NEW.depart_at THEN
      NEW.booking_cutoff_at := NEW.depart_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Hold release reads the hold length from the rules.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'pilot-expire-holds',
      '*/5 * * * *',
      $job$select public.pilot_expire_reservations(
        coalesce((select hold_minutes from public.business_rules where id = 1), 60))$job$
    );
  END IF;
END
$$;
