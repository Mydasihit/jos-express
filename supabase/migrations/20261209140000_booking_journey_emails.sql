-- Booking-journey and retention emails.
-- Re-runnable: every statement is IF NOT EXISTS / idempotent. Additive only.

-- 1) Where a guest's emails go (optional at checkout).
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS contact_email text;

-- 2) One row per email sent for a booking. The unique index makes every send
--    idempotent: the app claims (booking_id, kind) before sending, so a
--    scheduler run that overlaps another never emails twice.
CREATE TABLE IF NOT EXISTS public.email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  email text NOT NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS email_log_booking_kind_key
  ON public.email_log (booking_id, kind);
CREATE INDEX IF NOT EXISTS email_log_email_kind_idx
  ON public.email_log (lower(email), kind, created_at DESC);

-- 3) People who said "no more marketing emails". Booking emails still go.
CREATE TABLE IF NOT EXISTS public.email_optouts (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Server-only tables: RLS on, no policies, no grants to API roles.
ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_optouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_log FROM anon, authenticated;
REVOKE ALL ON public.email_optouts FROM anon, authenticated;

-- 4) pg_net lets pg_cron call the app's email scheduler over HTTPS.
--    The cron job itself is created outside migrations, because its request
--    carries a secret that must not live in git (see DEPLOY.md).
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
