-- Pilot: new booking status for paid passengers who did not turn up.
-- Kept in its own migration so the new enum value is committed before
-- any later migration references it.
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'no_show';
