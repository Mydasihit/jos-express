-- ============================================================
-- 30-day pilot: guest checkout, bank-transfer holds, 8pm cut-off,
-- guaranteed departures and pilot tracking.
-- ============================================================

-- ---------- Trips ----------
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS guaranteed boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS dropoff_point text,
  ADD COLUMN IF NOT EXISTS booking_cutoff_at timestamptz,
  -- Naira spent from the empty-seat reserve on this departure (entered by admin).
  ADD COLUMN IF NOT EXISTS guarantee_cost int NOT NULL DEFAULT 0;

-- Default cut-off: 8:00pm Lagos time on the day before departure.
CREATE OR REPLACE FUNCTION public.set_trip_cutoff()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.booking_cutoff_at IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.depart_at IS DISTINCT FROM OLD.depart_at
         AND NEW.booking_cutoff_at IS NOT DISTINCT FROM OLD.booking_cutoff_at) THEN
    NEW.booking_cutoff_at :=
      ((date_trunc('day', NEW.depart_at AT TIME ZONE 'Africa/Lagos') - interval '4 hours')
        AT TIME ZONE 'Africa/Lagos');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_trip_cutoff ON public.trips;
CREATE TRIGGER trg_set_trip_cutoff
  BEFORE INSERT OR UPDATE OF depart_at, booking_cutoff_at ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.set_trip_cutoff();

UPDATE public.trips SET booking_cutoff_at = NULL WHERE booking_cutoff_at IS NULL; -- fires trigger for existing rows

-- ---------- Bookings ----------
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS contact_name text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS refund_due boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_note text;

CREATE INDEX IF NOT EXISTS bookings_trip_status_idx ON public.bookings (trip_id, status);
CREATE INDEX IF NOT EXISTS bookings_created_at_idx ON public.bookings (created_at DESC);
CREATE INDEX IF NOT EXISTS trips_depart_at_idx ON public.trips (depart_at);

-- Seat counter: release seats when a booking is cancelled or refunded,
-- and take them back if it is reinstated.
CREATE OR REPLACE FUNCTION public.bump_trip_seats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n int := coalesce(array_length(NEW.seats, 1), 0);
  was_active boolean;
  is_active boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status::text NOT IN ('cancelled', 'refunded') THEN
      UPDATE public.trips SET seats_taken = seats_taken + n WHERE id = NEW.trip_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    was_active := OLD.status::text NOT IN ('cancelled', 'refunded');
    is_active := NEW.status::text NOT IN ('cancelled', 'refunded');
    IF was_active AND NOT is_active THEN
      UPDATE public.trips SET seats_taken = greatest(0, seats_taken - n) WHERE id = NEW.trip_id;
    ELSIF NOT was_active AND is_active THEN
      UPDATE public.trips SET seats_taken = seats_taken + n WHERE id = NEW.trip_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------- Release unpaid holds ----------
-- An online booking waiting for a bank transfer holds its seats until
-- the earlier of (created_at + hold) and the trip's booking cut-off.
CREATE OR REPLACE FUNCTION public.pilot_expire_reservations(_hold_minutes int DEFAULT 60)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n int;
BEGIN
  WITH x AS (
    UPDATE public.bookings b
       SET status = 'cancelled',
           cancel_reason = 'payment_timeout',
           cancelled_at = now()
      FROM public.trips t
     WHERE t.id = b.trip_id
       AND b.status = 'reserved'
       AND b.channel = 'online'
       AND (b.created_at < now() - make_interval(mins => _hold_minutes)
            OR now() > coalesce(t.booking_cutoff_at, t.depart_at))
    RETURNING 1
  )
  SELECT count(*) INTO n FROM x;
  RETURN n;
END;
$$;

-- ---------- Atomic guest booking ----------
CREATE OR REPLACE FUNCTION public.pilot_create_booking(
  _trip_id uuid,
  _seats int[],
  _passengers jsonb,
  _contact_name text,
  _contact_phone text,
  _source text,
  _hold_minutes int DEFAULT 60
)
RETURNS TABLE (o_booking_id uuid, o_reference text, o_total int, o_hold_until timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.trips%ROWTYPE;
  n int := coalesce(array_length(_seats, 1), 0);
  taken int[];
  ref text;
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
  bid uuid;
  tot int;
BEGIN
  PERFORM public.pilot_expire_reservations(_hold_minutes);

  SELECT * INTO t FROM public.trips WHERE id = _trip_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This departure no longer exists.';
  END IF;
  IF t.status::text NOT IN ('scheduled', 'boarding') THEN
    RAISE EXCEPTION 'This departure is not open for booking.';
  END IF;
  IF now() > coalesce(t.booking_cutoff_at, t.depart_at) THEN
    RAISE EXCEPTION 'Booking for this departure has closed.';
  END IF;
  IF n = 0 THEN
    RAISE EXCEPTION 'Pick at least one seat.';
  END IF;
  IF jsonb_array_length(_passengers) <> n THEN
    RAISE EXCEPTION 'Each seat needs a passenger name.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(_seats) s WHERE s < 1 OR s > t.capacity) THEN
    RAISE EXCEPTION 'That seat does not exist on this car.';
  END IF;
  IF (SELECT count(DISTINCT s) FROM unnest(_seats) s) <> n THEN
    RAISE EXCEPTION 'The same seat was picked twice.';
  END IF;

  SELECT coalesce(array_agg(s), '{}') INTO taken
    FROM public.bookings b, unnest(b.seats) s
   WHERE b.trip_id = _trip_id
     AND b.status::text NOT IN ('cancelled', 'refunded');
  IF _seats && taken THEN
    RAISE EXCEPTION 'One of those seats was just taken. Please pick again.';
  END IF;

  LOOP
    ref := 'JX-';
    FOR i IN 1..6 LOOP
      ref := ref || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.bookings bb WHERE bb.reference = ref);
  END LOOP;

  tot := t.fare * n;

  INSERT INTO public.bookings
    (reference, trip_id, passenger_user_id, seats, total, status, channel,
     contact_name, contact_phone, source, payment_method)
  VALUES
    (ref, _trip_id, NULL, _seats, tot, 'reserved', 'online',
     _contact_name, _contact_phone, nullif(_source, ''), 'bank_transfer')
  RETURNING id INTO bid;

  INSERT INTO public.booking_passengers (booking_id, full_name, phone, seat_no)
  SELECT bid, x.p->>'name', nullif(x.p->>'phone', ''), _seats[x.ord::int]
    FROM jsonb_array_elements(_passengers) WITH ORDINALITY AS x(p, ord);

  RETURN QUERY SELECT
    bid,
    ref,
    tot,
    least(now() + make_interval(mins => _hold_minutes), coalesce(t.booking_cutoff_at, t.depart_at));
END;
$$;

-- Only the server (service role) may call these.
REVOKE ALL ON FUNCTION public.pilot_expire_reservations(int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pilot_create_booking(uuid, int[], jsonb, text, text, text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pilot_expire_reservations(int) TO service_role;
GRANT EXECUTE ON FUNCTION public.pilot_create_booking(uuid, int[], jsonb, text, text, text, int) TO service_role;
