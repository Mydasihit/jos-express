-- Walk-in (cash at the park) bookings, sold by staff on departure morning.
-- Same seat lock and clash check as online bookings, but allowed after the
-- 8pm online cut-off, up to the end of the departure window.
-- _fare_per_seat lets staff sell the empty-seat offer (e.g. N17,000); it can
-- never be above the departure's fare. Re-runnable (CREATE OR REPLACE).
CREATE OR REPLACE FUNCTION public.pilot_walkin_booking(
  _trip_id uuid,
  _seats int[],
  _passengers jsonb,
  _fare_per_seat int DEFAULT NULL,
  _note text DEFAULT NULL
)
RETURNS TABLE (o_booking_id uuid, o_reference text, o_total int)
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
  fare int;
  first_phone text;
BEGIN
  PERFORM public.pilot_expire_reservations(60);

  SELECT * INTO t FROM public.trips WHERE id = _trip_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This departure no longer exists.';
  END IF;
  IF t.status::text NOT IN ('scheduled', 'boarding') THEN
    RAISE EXCEPTION 'This departure is not open for booking.';
  END IF;
  IF now() > t.depart_at + interval '30 minutes' THEN
    RAISE EXCEPTION 'This departure has already left.';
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

  fare := coalesce(_fare_per_seat, t.fare);
  IF fare < 1 OR fare > t.fare THEN
    RAISE EXCEPTION 'Walk-in fare must be between N1 and the departure fare.';
  END IF;

  SELECT coalesce(array_agg(s), '{}') INTO taken
    FROM public.bookings b, unnest(b.seats) s
   WHERE b.trip_id = _trip_id
     AND b.status::text NOT IN ('cancelled', 'refunded');
  IF _seats && taken THEN
    RAISE EXCEPTION 'That seat is already sold. Pick another seat.';
  END IF;

  LOOP
    ref := 'JX-';
    FOR i IN 1..6 LOOP
      ref := ref || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.bookings bb WHERE bb.reference = ref);
  END LOOP;

  first_phone := nullif(_passengers->0->>'phone', '');

  INSERT INTO public.bookings
    (reference, trip_id, passenger_user_id, seats, total, status, channel,
     contact_name, contact_phone, source, payment_method, paid_at, admin_note)
  VALUES
    (ref, _trip_id, NULL, _seats, fare * n, 'paid', 'walk_in',
     _passengers->0->>'name', first_phone, 'walk_in', 'cash', now(), _note)
  RETURNING id INTO bid;

  INSERT INTO public.booking_passengers (booking_id, full_name, phone, seat_no)
  SELECT bid, x.p->>'name', nullif(x.p->>'phone', ''), _seats[x.ord::int]
    FROM jsonb_array_elements(_passengers) WITH ORDINALITY AS x(p, ord);

  RETURN QUERY SELECT bid, ref, fare * n;
END;
$$;

REVOKE ALL ON FUNCTION public.pilot_walkin_booking(uuid, int[], jsonb, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pilot_walkin_booking(uuid, int[], jsonb, int, text) TO service_role;
