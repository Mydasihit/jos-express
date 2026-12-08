ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS welcomed_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;

-- Backfill email from auth.users so notifications can look up passenger email quickly.
UPDATE public.profiles p SET email = u.email FROM auth.users u WHERE p.id = u.id AND p.email IS NULL;

-- Keep email in sync on user creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles (id, full_name, phone, email)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'full_name',''),
      coalesce(new.raw_user_meta_data->>'phone',''),
      new.email
    );
  insert into public.user_roles (user_id, role) values (new.id, 'passenger');
  return new;
end; $function$;