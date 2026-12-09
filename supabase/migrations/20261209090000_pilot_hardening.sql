-- ============================================================
-- Pilot hardening: desk actions move into SQL so every seat change
-- happens under the trip row lock, with strict status rules.
--
-- Re-runnable: CREATE OR REPLACE only.
-- ============================================================

CREATE OR REPLACE FUNCTION public.pilot_admin_booking_action(
  _booking_id uuid,
  _action text,
  _note text DEFAULT NULL,
  _payment_method text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b public.bookings%ROWTYPE;
  v_trip uuid;
  cur text;
  clash boolean;
BEGIN
  SELECT bk.trip_id INTO v_trip FROM public.bookings bk WHERE bk.id = _booking_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;

  -- Lock order matches pilot_create_booking: trip first, then booking.
  PERFORM 1 FROM public.trips WHERE id = v_trip FOR UPDATE;
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  cur := b.status::text;

  IF _action = 'confirm_paid' THEN
    IF cur = 'reserved' THEN
      NULL;
    ELSIF cur = 'cancelled' AND b.cancel_reason = 'payment_timeout' THEN
      -- A transfer arrived after the hold expired: reinstate only if the seats are free.
      SELECT EXISTS (
        SELECT 1 FROM public.bookings o, unnest(o.seats) s
         WHERE o.trip_id = b.trip_id
           AND o.id <> b.id
           AND o.status::text NOT IN ('cancelled', 'refunded')
           AND s = ANY (b.seats)
      ) INTO clash;
      IF clash THEN
        RAISE EXCEPTION 'Those seats were resold. Refund this payment or move the passenger.';
      END IF;
    ELSE
      RAISE EXCEPTION 'Cannot confirm payment on a % booking.', cur;
    END IF;
    UPDATE public.bookings
       SET status = 'paid', paid_at = now(), cancel_reason = NULL, cancelled_at = NULL,
           payment_method = coalesce(_payment_method, payment_method, 'bank_transfer')
     WHERE id = b.id;

  ELSIF _action = 'mark_boarded' THEN
    IF cur NOT IN ('paid', 'checked_in') THEN
      RAISE EXCEPTION 'Cannot board a % booking.', cur;
    END IF;
    UPDATE public.bookings SET status = 'boarded' WHERE id = b.id;
    UPDATE public.booking_passengers SET checked_in = true WHERE booking_id = b.id;

  ELSIF _action = 'mark_no_show' THEN
    IF cur NOT IN ('paid', 'checked_in') THEN
      RAISE EXCEPTION 'Cannot mark a % booking as a no-show.', cur;
    END IF;
    UPDATE public.bookings SET status = 'no_show' WHERE id = b.id;

  ELSIF _action = 'cancel' THEN
    IF cur NOT IN ('reserved', 'paid', 'checked_in') THEN
      RAISE EXCEPTION 'Cannot cancel a % booking.', cur;
    END IF;
    UPDATE public.bookings
       SET status = 'cancelled', cancel_reason = 'admin_cancel', cancelled_at = now(),
           refund_due = (cur IN ('paid', 'checked_in'))
     WHERE id = b.id;

  ELSIF _action = 'mark_refunded' THEN
    IF NOT b.refund_due THEN
      RAISE EXCEPTION 'Cannot mark refunded: no refund is due on this booking.';
    END IF;
    UPDATE public.bookings SET status = 'refunded', refund_due = false WHERE id = b.id;

  ELSE
    RAISE EXCEPTION 'Unknown action %.', _action;
  END IF;

  IF _note IS NOT NULL AND _note <> '' THEN
    UPDATE public.bookings SET admin_note = _note WHERE id = b.id;
  END IF;

  RETURN (SELECT status::text FROM public.bookings WHERE id = b.id);
END;
$$;

REVOKE ALL ON FUNCTION public.pilot_admin_booking_action(uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pilot_admin_booking_action(uuid, text, text, text)
  TO service_role;
