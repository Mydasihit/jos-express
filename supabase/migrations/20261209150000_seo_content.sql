-- SEO content: competitor fare table, FAQs, testimonials, site details and
-- park details. Public pages render from these; admins edit them.
-- Re-runnable: IF NOT EXISTS / ON CONFLICT / guarded seeds. Additive only.

-- updated_at helper for the tables below. Only a real change moves the date,
-- so sitemap lastmod and "updated" labels stay honest.
CREATE OR REPLACE FUNCTION public.seo_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;

-- Parks: bump seo_updated_at only when a field shown on the park page changes.
CREATE OR REPLACE FUNCTION public.parks_touch_seo_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (NEW.name, NEW.address, NEW.slug, NEW.lat, NEW.lng, NEW.directions,
      NEW.what_to_bring, NEW.opening_hours, NEW.photos)
     IS DISTINCT FROM
     (OLD.name, OLD.address, OLD.slug, OLD.lat, OLD.lng, OLD.directions,
      OLD.what_to_bring, OLD.opening_hours, OLD.photos) THEN
    NEW.seo_updated_at := now();
  END IF;
  RETURN NEW;
END $$;

-- 1) What other operators charge on a route. Dated: pages warn when
--    checked_at is older than 45 days. Never marked up as our own offers.
CREATE TABLE IF NOT EXISTS public.market_fares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  operator_name text NOT NULL,
  vehicle text NOT NULL,
  seats int CHECK (seats IS NULL OR seats > 0),
  price int NOT NULL CHECK (price >= 0),
  price_max int CHECK (price_max IS NULL OR price_max >= price),
  departure_times text,
  booking_method text,
  pickup_point text,
  source_url text,
  sort int NOT NULL DEFAULT 0,
  checked_at date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS market_fares_route_idx ON public.market_fares (route_id, sort);

-- 2) FAQs. scope 'general' feeds /faq; scope 'route' feeds one route page.
--    Answers may use {fare}, {departure}, {park}, {dropoff}, {duration},
--    {distance}, {cutoff} and {hold}, filled from live data at render time.
CREATE TABLE IF NOT EXISTS public.faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('general', 'route')),
  route_id uuid REFERENCES public.routes(id) ON DELETE CASCADE,
  question text NOT NULL,
  answer text NOT NULL,
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (scope = 'general' OR route_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS faqs_scope_idx ON public.faqs (scope, route_id, sort);

-- 3) Passenger testimonials. Shown only when published AND consent recorded.
CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  first_name text NOT NULL,
  quote text NOT NULL,
  travel_month date NOT NULL,
  consent_given_at timestamptz NOT NULL,
  consent_note text NOT NULL,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4) One row of business details used across pages and structured data.
CREATE TABLE IF NOT EXISTS public.site_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  legal_name text NOT NULL DEFAULT 'Yaries Digital Labs Ltd',
  phone_display text NOT NULL DEFAULT '0806 410 3799',
  whatsapp text NOT NULL DEFAULT '2348064103799',
  email text,
  address text,
  same_as text[] NOT NULL DEFAULT '{}',
  google_review_url text,
  dropoff_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.site_settings (id, dropoff_points)
VALUES (1, '[{"name":"Jabi","city":"Abuja","details":"Jabi, Abuja. Your driver confirms the exact stop on the way.","onward":"Bolt, Uber and taxis pick up around Jabi. Allow 15 to 30 minutes to most of central Abuja."}]'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 5) Park page details.
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS slug text;
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS lat double precision;
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS lng double precision;
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS directions text;
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS what_to_bring text;
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS opening_hours text;
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.parks ADD COLUMN IF NOT EXISTS seo_updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.parks
   SET slug = trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'))
 WHERE slug IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS parks_slug_key ON public.parks (slug);

-- updated_at triggers
DROP TRIGGER IF EXISTS market_fares_touch ON public.market_fares;
CREATE TRIGGER market_fares_touch BEFORE UPDATE ON public.market_fares
  FOR EACH ROW EXECUTE FUNCTION public.seo_touch_updated_at();
DROP TRIGGER IF EXISTS faqs_touch ON public.faqs;
CREATE TRIGGER faqs_touch BEFORE UPDATE ON public.faqs
  FOR EACH ROW EXECUTE FUNCTION public.seo_touch_updated_at();
DROP TRIGGER IF EXISTS testimonials_touch ON public.testimonials;
CREATE TRIGGER testimonials_touch BEFORE UPDATE ON public.testimonials
  FOR EACH ROW EXECUTE FUNCTION public.seo_touch_updated_at();
DROP TRIGGER IF EXISTS site_settings_touch ON public.site_settings;
CREATE TRIGGER site_settings_touch BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.seo_touch_updated_at();
DROP TRIGGER IF EXISTS parks_seo_touch ON public.parks;
CREATE TRIGGER parks_seo_touch BEFORE UPDATE ON public.parks
  FOR EACH ROW EXECUTE FUNCTION public.parks_touch_seo_updated_at();

-- Server-only tables: RLS on, no policies, no grants to API roles.
-- Public pages read them with the service role on the server.
ALTER TABLE public.market_fares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.market_fares FROM anon, authenticated;
REVOKE ALL ON public.faqs FROM anon, authenticated;
REVOKE ALL ON public.testimonials FROM anon, authenticated;
REVOKE ALL ON public.site_settings FROM anon, authenticated;

-- 6) Seeds (only when the table has nothing for that route / scope yet).
--    Competitor prices as supplied in the SEO brief, December 2026.
INSERT INTO public.market_fares
  (route_id, operator_name, vehicle, seats, price, price_max, departure_times, booking_method, sort, checked_at)
SELECT r.id, v.operator_name, v.vehicle, v.seats, v.price, v.price_max, v.departure_times, v.booking_method, v.sort, DATE '2026-12-09'
  FROM public.routes r
  CROSS JOIN (VALUES
    ('Park walk-in', 'Bus or car, cramped', NULL::int, 11200, 13200, 'When full', 'Walk in at the park', 10),
    ('Park walk-in', '5-seater', 4, 17000, NULL::int, 'When full', 'Walk in at the park', 20),
    ('Plateau Riders', 'Toyota Sienna 7-seater', 6, 16000, NULL::int, '7am to 10am', NULL, 30),
    ('Valgee', '12-seater', 11, 16000, NULL::int, '7am, 8am, 10am, 12:30pm, 1:30pm', NULL, 40),
    ('Valgee', 'Prestige 5-seater', 4, 26000, NULL::int, '7am, 8am, 10am, 12:30pm, 1:30pm', NULL, 50),
    ('Nengee', '5-seater', 4, 24000, NULL::int, '7am, 1pm', NULL, 60)
  ) AS v(operator_name, vehicle, seats, price, price_max, departure_times, booking_method, sort)
 WHERE r.origin = 'Jos' AND r.destination = 'Abuja'
   AND NOT EXISTS (SELECT 1 FROM public.market_fares m WHERE m.route_id = r.id);

INSERT INTO public.faqs (scope, route_id, question, answer, sort)
SELECT 'route', r.id, v.q, v.a, v.sort
  FROM public.routes r
  CROSS JOIN (VALUES
    ('How much is transport from Jos to Abuja with Jos Express?', '{fare} per seat in a 5-seater car. That is the full price.', 10),
    ('What time does the car leave Jos?', '{departure} from {park}. It leaves within 30 minutes of that, even if it is not full.', 20),
    ('Where do I board in Jos?', 'At {park}. Your ticket shows the park and your seat number.', 30),
    ('Where do you drop off in Abuja?', 'At {dropoff}, Abuja.', 40),
    ('How long is the journey from Jos to Abuja?', 'About {duration} hours by road ({distance} km), depending on traffic and checkpoints.', 50),
    ('How many people are in the car?', 'Four passengers and the driver. One in front, three at the back. No squeezing.', 60),
    ('How do I pay?', 'Online with Paystack: card, bank transfer or USSD. Your seat is confirmed as soon as you pay.', 70),
    ('When does booking close?', 'At {cutoff} the night before you travel.', 80)
  ) AS v(q, a, sort)
 WHERE r.origin = 'Jos' AND r.destination = 'Abuja'
   AND NOT EXISTS (SELECT 1 FROM public.faqs f WHERE f.route_id = r.id);

INSERT INTO public.faqs (scope, question, answer, sort)
SELECT 'general', v.q, v.a, v.sort
  FROM (VALUES
    ('How do I book a seat?', 'Pick your departure, choose your seat, enter your name and phone, then pay online. Your ticket opens straight away on your phone.', 10),
    ('How do I pay?', 'Online with Paystack: card, bank transfer or USSD. We hold your seat for {hold} minutes while you pay.', 20),
    ('Can I cancel?', 'Yes. Cancel free from your ticket page until {cutoff} the night before you travel. After that, a missed trip is not refunded.', 30),
    ('What happens if the car is not full?', 'It still leaves. Departures are guaranteed: the car leaves within 30 minutes of the time on your ticket.', 40),
    ('Do I need to print my ticket?', 'No. Show the ticket on your phone at the park. Staff check your name and seat.', 50),
    ('How do I reach you?', 'WhatsApp or call us on our support line. We reply fastest on WhatsApp.', 60)
  ) AS v(q, a, sort)
 WHERE NOT EXISTS (SELECT 1 FROM public.faqs f WHERE f.scope = 'general');
