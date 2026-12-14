-- V1 phase 3: weekly timetable that creates departures ahead, moving a
-- booking to another departure, and cancelling a whole departure.
-- Re-runnable.

-- 1. Timetable --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trip_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  park_id uuid REFERENCES public.parks(id) ON DELETE SET NULL,
  -- Days it runs, 0 = Sunday … 6 = Saturday.
  weekdays smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}'
    CHECK (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[] AND cardinality(weekdays) > 0),
  depart_time time NOT NULL,
  fare integer NOT NULL CHECK (fare BETWEEN 0 AND 1000000),
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 100),
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  driver_id uuid REFERENCES public.drivers(id) ON DELETE SET NULL,
  guaranteed boolean NOT NULL DEFAULT true,
  dropoff_point text,
  active boolean NOT NULL DEFAULT true,
  starts_on date NOT NULL DEFAULT (now() AT TIME ZONE 'Africa/Lagos')::date,
  ends_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on IS NULL OR ends_on >= starts_on)
);

ALTER TABLE public.trip_schedules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trip_schedules FROM anon, authenticated;

DROP TRIGGER IF EXISTS trip_schedules_touch ON public.trip_schedules;
CREATE TRIGGER trip_schedules_touch BEFORE UPDATE ON public.trip_schedules
  FOR EACH ROW EXECUTE FUNCTION public.business_rules_touch();

ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS schedule_id uuid
  REFERENCES public.trip_schedules(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS trips_schedule_id_idx ON public.trips (schedule_id);
-- Set when a timetable edit retires an empty future departure (it is also
-- cancelled). Such a slot may be created again by the timetable.
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS retired_at timestamptz;
CREATE INDEX IF NOT EXISTS trips_route_depart_idx ON public.trips (route_id, depart_at);

-- 2. Seat count from the bookings themselves (used after moves) -------------
CREATE OR REPLACE FUNCTION public.recount_trip_seats(_trip uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.trips t
     SET seats_taken = coalesce((
       SELECT sum(coalesce(array_length(b.seats, 1), 0))
         FROM public.bookings b
        WHERE b.trip_id = t.id AND b.status::text NOT IN ('cancelled', 'refunded')
     ), 0)
   WHERE t.id = _trip;
$$;

-- 3. Create departures from the timetable ------------------------------------
-- One departure per schedule per running day, up to N days ahead (from the
-- rules). A day that already has a departure for that route at that time is
-- skipped, including one an admin cancelled (so cancelling a day sticks).
-- The only exception: an empty departure the timetable itself retired when
-- it was edited (cancelled, with retired_at set). Nothing is ever deleted.
CREATE OR REPLACE FUNCTION public.generate_scheduled_trips(_days integer DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  horizon int;
  today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
  fee int;
  n int := 0;
  added int;
BEGIN
  SELECT coalesce(_days, schedule_days_ahead, 14), default_booking_fee
    INTO horizon, fee
    FROM public.business_rules WHERE id = 1;
  horizon := coalesce(horizon, _days, 14);
  fee := coalesce(fee, 0);

  WITH days AS (
    SELECT (today + g)::date AS d FROM generate_series(0, horizon) g
  ), wanted AS (
    SELECT s.*, r.duration_hrs, r.default_dropoff, r.booking_fee AS route_fee,
           v.capacity AS vehicle_capacity, dr.user_id AS driver_user,
           ((days.d + s.depart_time) AT TIME ZONE 'Africa/Lagos') AS depart_at
      FROM public.trip_schedules s
      JOIN public.routes r ON r.id = s.route_id AND r.active
      JOIN days ON extract(dow FROM days.d)::smallint = ANY (s.weekdays)
      LEFT JOIN public.vehicles v ON v.id = s.vehicle_id
      LEFT JOIN public.drivers dr ON dr.id = s.driver_id
     WHERE s.active
       AND days.d >= s.starts_on
       AND (s.ends_on IS NULL OR days.d <= s.ends_on)
  ), ins AS (
    INSERT INTO public.trips
      (route_id, park_id, depart_at, arrive_at, fare, booking_fee, capacity,
       vehicle_id, driver_id, driver_user_id, guaranteed, dropoff_point, status, schedule_id)
    SELECT w.route_id, w.park_id, w.depart_at,
           w.depart_at + make_interval(secs => coalesce(w.duration_hrs, 4) * 3600),
           w.fare, least(w.fare, coalesce(w.route_fee, fee)),
           coalesce(w.vehicle_capacity, w.capacity),
           w.vehicle_id, w.driver_id, w.driver_user, w.guaranteed,
           coalesce(w.dropoff_point, w.default_dropoff), 'scheduled', w.id
      FROM wanted w
     WHERE w.depart_at > now()
       AND NOT EXISTS (
         SELECT 1 FROM public.trips t
          WHERE t.route_id = w.route_id AND t.depart_at = w.depart_at
            AND t.retired_at IS NULL
       )
    RETURNING 1
  )
  SELECT count(*) INTO added FROM ins;
  n := n + added;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_scheduled_trips(integer) FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- 00:15 UTC = 01:15 Lagos, every day.
    PERFORM cron.schedule('generate-trips', '15 0 * * *',
      $job$select public.generate_scheduled_trips()$job$);
  END IF;
END
$$;

-- 4. Move a booking to another departure --------------------------------------
-- Same number of seats; the price paid stays as it was.
CREATE OR REPLACE FUNCTION public.admin_move_booking(_booking_id uuid, _to_trip uuid, _seats integer[])
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bookings%ROWTYPE;
  from_trip uuid;
  t public.trips%ROWTYPE;
  n int := coalesce(array_length(_seats, 1), 0);
  taken int[];
BEGIN
  SELECT trip_id INTO from_trip FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found.'; END IF;
  IF from_trip = _to_trip THEN RAISE EXCEPTION 'Pick a different departure.'; END IF;

  -- Lock both trips in a fixed order, then the booking.
  PERFORM 1 FROM public.trips WHERE id IN (from_trip, _to_trip) ORDER BY id FOR UPDATE;
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  SELECT * INTO t FROM public.trips WHERE id = _to_trip;
  IF NOT FOUND THEN RAISE EXCEPTION 'That departure no longer exists.'; END IF;

  IF b.status::text NOT IN ('reserved', 'paid', 'checked_in') THEN
    RAISE EXCEPTION 'Only active bookings can be moved (this one is %).', b.status;
  END IF;
  IF t.status::text NOT IN ('scheduled', 'boarding') THEN
    RAISE EXCEPTION 'That departure is not open.';
  END IF;
  IF n <> coalesce(array_length(b.seats, 1), 0) THEN
    RAISE EXCEPTION 'Pick % seat(s), one for each passenger.', coalesce(array_length(b.seats, 1), 0);
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(_seats) s WHERE s < 1 OR s > t.capacity) THEN
    RAISE EXCEPTION 'That seat does not exist on that departure.';
  END IF;
  IF (SELECT count(DISTINCT s) FROM unnest(_seats) s) <> n THEN
    RAISE EXCEPTION 'The same seat was picked twice.';
  END IF;
  SELECT coalesce(array_agg(s), '{}') INTO taken
    FROM public.bookings o, unnest(o.seats) s
   WHERE o.trip_id = _to_trip AND o.status::text NOT IN ('cancelled', 'refunded');
  IF _seats && taken THEN
    RAISE EXCEPTION 'One of those seats is taken on that departure.';
  END IF;

  -- Passengers keep their order: the first passenger (by old seat) gets the first new seat.
  WITH old AS (
    SELECT id, row_number() OVER (ORDER BY seat_no, id) AS rn
      FROM public.booking_passengers WHERE booking_id = b.id
  )
  UPDATE public.booking_passengers p
     SET seat_no = _seats[old.rn::int], checked_in = false
    FROM old WHERE p.id = old.id;

  UPDATE public.bookings
     SET trip_id = _to_trip, seats = _seats,
         admin_note = trim(both ' ' FROM coalesce(admin_note, '') || ' Moved from another departure.')
   WHERE id = b.id;

  PERFORM public.recount_trip_seats(from_trip);
  PERFORM public.recount_trip_seats(_to_trip);
  RETURN 'moved';
END;
$$;

REVOKE ALL ON FUNCTION public.admin_move_booking(uuid, uuid, integer[]) FROM PUBLIC, anon, authenticated;

-- 5. Cancel a whole departure -------------------------------------------------
-- Cancels every active booking on it; paid ones are flagged for a refund.
CREATE OR REPLACE FUNCTION public.admin_cancel_trip(_trip uuid, _note text DEFAULT NULL)
RETURNS TABLE (o_booking_id uuid, o_was_paid boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM public.trips WHERE id = _trip FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Departure not found.'; END IF;
  IF EXISTS (SELECT 1 FROM public.trips WHERE id = _trip AND status::text IN ('departed', 'completed')) THEN
    RAISE EXCEPTION 'This departure has already left.';
  END IF;

  RETURN QUERY
  WITH hit AS (
    SELECT id, status::text IN ('paid', 'checked_in') AS paid
      FROM public.bookings
     WHERE trip_id = _trip AND status::text IN ('reserved', 'paid', 'checked_in')
       FOR UPDATE
  ), upd AS (
    UPDATE public.bookings b
       SET status = 'cancelled', cancel_reason = 'trip_cancelled', cancelled_at = now(),
           refund_due = hit.paid,
           admin_note = CASE WHEN _note IS NULL OR _note = '' THEN b.admin_note
                             ELSE trim(both ' ' FROM coalesce(b.admin_note, '') || ' ' || _note) END
      FROM hit WHERE b.id = hit.id
    RETURNING b.id, hit.paid
  )
  SELECT upd.id, upd.paid FROM upd;

  UPDATE public.trips SET status = 'cancelled' WHERE id = _trip;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_cancel_trip(uuid, text) FROM PUBLIC, anon, authenticated;
