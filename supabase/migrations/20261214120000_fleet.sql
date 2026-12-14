-- V1 phase 2: vehicles with their own seat layout, drivers who don't need a
-- login, and a driver link on each departure. Re-runnable.

-- 1. Vehicles: seat layout and a few details ---------------------------------
-- front_seats: passenger seats beside the driver. seats_per_row: seats in each
-- row behind. A 5-seater car is 1 + rows of 3 (4 passengers).
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS front_seats smallint NOT NULL DEFAULT 1
  CHECK (front_seats BETWEEN 0 AND 3);
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS seats_per_row smallint NOT NULL DEFAULT 3
  CHECK (seats_per_row BETWEEN 1 AND 6);
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS make_model text;
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS notes text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicles_capacity_range') THEN
    ALTER TABLE public.vehicles
      ADD CONSTRAINT vehicles_capacity_range CHECK (capacity BETWEEN 1 AND 100);
  END IF;
END
$$;

-- One vehicle per plate, ignoring case and spaces.
CREATE UNIQUE INDEX IF NOT EXISTS vehicles_plate_key
  ON public.vehicles (upper(regexp_replace(plate, '\s', '', 'g')));

-- 2. Drivers: name and phone of their own; a login becomes optional -----------
ALTER TABLE public.drivers ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS default_vehicle_id uuid
  REFERENCES public.vehicles(id) ON DELETE SET NULL;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

-- Fill names/phones for any driver who signed up with an account.
UPDATE public.drivers d
   SET full_name = coalesce(d.full_name, p.full_name),
       phone = coalesce(d.phone, p.phone)
  FROM public.profiles p
 WHERE p.id = d.user_id
   AND (d.full_name IS NULL OR d.phone IS NULL);

-- A login can belong to only one driver record.
CREATE UNIQUE INDEX IF NOT EXISTS drivers_user_id_key
  ON public.drivers (user_id) WHERE user_id IS NOT NULL;

DROP POLICY IF EXISTS "drivers admin delete" ON public.drivers;
CREATE POLICY "drivers admin delete" ON public.drivers FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::app_role));

-- 3. Departures point at a driver record (with or without a login) -----------
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS driver_id uuid
  REFERENCES public.drivers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS trips_driver_id_idx ON public.trips (driver_id);
CREATE INDEX IF NOT EXISTS trips_vehicle_id_idx ON public.trips (vehicle_id);
