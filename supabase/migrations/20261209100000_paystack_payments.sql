-- ============================================================
-- Paystack card / bank / USSD payments.
-- Re-runnable: IF NOT EXISTS / CREATE OR REPLACE throughout.
-- ============================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS payment_ref text,          -- provider transaction reference
  ADD COLUMN IF NOT EXISTS payment_fee int;           -- provider fee in naira, if reported

-- Every webhook / verify result we act on, keyed so a repeat is a no-op.
CREATE TABLE IF NOT EXISTS public.payment_events (
  id text PRIMARY KEY,                 -- e.g. paystack:charge.success:<transaction id>
  provider text NOT NULL,
  booking_reference text,
  amount_kobo bigint,
  outcome text NOT NULL,
  payload jsonb,
  received_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_events FROM anon, authenticated;
GRANT ALL ON public.payment_events TO service_role;

-- Record a successful provider payment against a booking.
-- Returns one of:
--   paid           booking is now paid
--   already_paid   booking was already paid (idempotent repeat)
--   reinstated     hold had expired; seats were still free, booking is now paid
--   refund_due     hold had expired and the seats were resold; flagged for refund
--   amount_mismatch / not_found / not_payable
CREATE OR REPLACE FUNCTION public.pilot_record_payment(
  _reference text,
  _amount_naira int,
  _method text,
  _provider_ref text,
  _fee_naira int DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b public.bookings%ROWTYPE;
  v_trip uuid;
  clash boolean;
BEGIN
  SELECT trip_id INTO v_trip FROM public.bookings WHERE reference = _reference;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  PERFORM 1 FROM public.trips WHERE id = v_trip FOR UPDATE;
  SELECT * INTO b FROM public.bookings WHERE reference = _reference FOR UPDATE;

  IF b.status::text IN ('paid', 'checked_in', 'boarded', 'completed', 'no_show') THEN
    RETURN 'already_paid';
  END IF;
  IF _amount_naira <> b.total THEN
    RETURN 'amount_mismatch';
  END IF;

  IF b.status::text = 'reserved' THEN
    UPDATE public.bookings
       SET status = 'paid', paid_at = now(), payment_method = _method,
           payment_ref = _provider_ref, payment_fee = _fee_naira
     WHERE id = b.id;
    RETURN 'paid';
  END IF;

  IF b.status::text = 'cancelled' AND b.cancel_reason = 'payment_timeout' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.bookings o, unnest(o.seats) s
       WHERE o.trip_id = b.trip_id AND o.id <> b.id
         AND o.status::text NOT IN ('cancelled', 'refunded')
         AND s = ANY (b.seats)
    ) INTO clash;
    IF clash THEN
      UPDATE public.bookings
         SET refund_due = true, payment_method = _method, payment_ref = _provider_ref,
             payment_fee = _fee_naira, paid_at = now(),
             admin_note = 'Paid after hold expired; seats resold. Refund needed.'
       WHERE id = b.id;
      RETURN 'refund_due';
    END IF;
    UPDATE public.bookings
       SET status = 'paid', paid_at = now(), cancel_reason = NULL, cancelled_at = NULL,
           payment_method = _method, payment_ref = _provider_ref, payment_fee = _fee_naira
     WHERE id = b.id;
    RETURN 'reinstated';
  END IF;

  -- Customer or admin cancelled, then paid anyway: keep it cancelled, owe a refund.
  IF b.status::text = 'cancelled' THEN
    UPDATE public.bookings
       SET refund_due = true, payment_method = _method, payment_ref = _provider_ref,
           payment_fee = _fee_naira, paid_at = now()
     WHERE id = b.id;
    RETURN 'refund_due';
  END IF;

  RETURN 'not_payable';
END;
$$;

REVOKE ALL ON FUNCTION public.pilot_record_payment(text, int, text, text, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pilot_record_payment(text, int, text, text, int)
  TO service_role;
