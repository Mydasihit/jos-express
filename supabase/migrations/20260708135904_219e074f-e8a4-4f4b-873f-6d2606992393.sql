
-- 1. Add 'reserved' status to booking_status enum for pay-at-park bookings
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'reserved' BEFORE 'paid';

-- 2. Attach handle_new_user trigger so new signups get a profile + passenger role
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Wipe all demo data — start clean at launch
TRUNCATE
  public.waybill_events,
  public.waybills,
  public.booking_passengers,
  public.bookings,
  public.trips,
  public.vehicles,
  public.drivers,
  public.park_staff,
  public.routes,
  public.parks
  RESTART IDENTITY CASCADE;
