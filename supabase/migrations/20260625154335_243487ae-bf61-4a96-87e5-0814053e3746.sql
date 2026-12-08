
-- enums
create type public.app_role as enum ('passenger','driver','park_staff','park_admin','super_admin');
create type public.park_status as enum ('approved','pending','suspended');
create type public.vehicle_status as enum ('verified','pending','maintenance');
create type public.verification_status as enum ('verified','pending','suspended');
create type public.trip_status as enum ('scheduled','boarding','departed','completed','cancelled');
create type public.booking_status as enum ('paid','checked_in','boarded','completed','cancelled','refunded');
create type public.booking_channel as enum ('online','walk_in');
create type public.waybill_status as enum ('registered','picked_up','in_transit','delivered','cancelled');

-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "profile self read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profile self update" on public.profiles for update to authenticated using (id = auth.uid());
create policy "profile self insert" on public.profiles for insert to authenticated with check (id = auth.uid());

-- user_roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique(user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create policy "user_roles self read" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'super_admin'));
create policy "user_roles super_admin write" on public.user_roles for all to authenticated using (public.has_role(auth.uid(),'super_admin')) with check (public.has_role(auth.uid(),'super_admin'));

-- handle new user
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
    values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'phone',''));
  insert into public.user_roles (user_id, role) values (new.id, 'passenger');
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- parks
create table public.parks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  manager_name text,
  phone text,
  status public.park_status not null default 'pending',
  created_at timestamptz not null default now()
);
grant select on public.parks to anon, authenticated;
grant insert, update, delete on public.parks to authenticated;
grant all on public.parks to service_role;
alter table public.parks enable row level security;
create policy "parks public read" on public.parks for select to anon, authenticated using (status = 'approved' or public.has_role(auth.uid(),'super_admin') or public.has_role(auth.uid(),'park_admin'));
create policy "parks super_admin write" on public.parks for all to authenticated using (public.has_role(auth.uid(),'super_admin')) with check (public.has_role(auth.uid(),'super_admin'));

-- vehicles
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  plate text not null unique,
  type text not null,
  capacity int not null,
  status public.vehicle_status not null default 'pending',
  park_id uuid references public.parks(id) on delete set null,
  driver_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.vehicles to authenticated;
grant all on public.vehicles to service_role;
alter table public.vehicles enable row level security;
create policy "vehicles read" on public.vehicles for select to authenticated using (
  driver_user_id = auth.uid()
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'super_admin')
);
create policy "vehicles admin write" on public.vehicles for all to authenticated using (
  public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
) with check (
  public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
);

-- drivers
create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade unique,
  park_id uuid references public.parks(id) on delete set null,
  license_no text,
  rating numeric(3,2) default 5.0,
  trips_count int default 0,
  verification public.verification_status not null default 'pending',
  onboarding_paid boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.drivers to authenticated;
grant all on public.drivers to service_role;
alter table public.drivers enable row level security;
create policy "drivers read" on public.drivers for select to authenticated using (
  user_id = auth.uid()
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'super_admin')
);
create policy "drivers self insert" on public.drivers for insert to authenticated with check (user_id = auth.uid());
create policy "drivers admin update" on public.drivers for update to authenticated using (
  public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
);

-- park_staff
create table public.park_staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  park_id uuid not null references public.parks(id) on delete cascade,
  staff_role text not null default 'counter',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique(user_id, park_id)
);
grant select, insert, update, delete on public.park_staff to authenticated;
grant all on public.park_staff to service_role;
alter table public.park_staff enable row level security;
create policy "park_staff read" on public.park_staff for select to authenticated using (
  user_id = auth.uid() or public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
);
create policy "park_staff admin write" on public.park_staff for all to authenticated using (
  public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
) with check (
  public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
);

-- routes
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  origin text not null,
  destination text not null,
  distance_km int,
  duration_hrs numeric(4,1),
  base_fare int not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(origin, destination)
);
grant select on public.routes to anon, authenticated;
grant all on public.routes to service_role;
alter table public.routes enable row level security;
create policy "routes public read" on public.routes for select to anon, authenticated using (true);
create policy "routes super_admin write" on public.routes for all to authenticated using (public.has_role(auth.uid(),'super_admin')) with check (public.has_role(auth.uid(),'super_admin'));

-- trips
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes(id) on delete restrict,
  park_id uuid references public.parks(id) on delete set null,
  driver_user_id uuid references auth.users(id) on delete set null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  depart_at timestamptz not null,
  arrive_at timestamptz,
  fare int not null,
  booking_fee int not null default 500,
  capacity int not null default 7,
  seats_taken int not null default 0,
  status public.trip_status not null default 'scheduled',
  created_at timestamptz not null default now()
);
grant select on public.trips to anon, authenticated;
grant insert, update, delete on public.trips to authenticated;
grant all on public.trips to service_role;
alter table public.trips enable row level security;
create policy "trips public read" on public.trips for select to anon, authenticated using (
  status in ('scheduled','boarding')
  or driver_user_id = auth.uid()
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'super_admin')
);
create policy "trips driver/admin write" on public.trips for all to authenticated using (
  driver_user_id = auth.uid() or public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
) with check (
  driver_user_id = auth.uid() or public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
);

-- bookings
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  trip_id uuid not null references public.trips(id) on delete restrict,
  passenger_user_id uuid references auth.users(id) on delete set null,
  seats int[] not null,
  total int not null,
  status public.booking_status not null default 'paid',
  channel public.booking_channel not null default 'online',
  created_at timestamptz not null default now()
);
grant select, insert, update on public.bookings to authenticated;
grant all on public.bookings to service_role;
alter table public.bookings enable row level security;
create policy "bookings read" on public.bookings for select to authenticated using (
  passenger_user_id = auth.uid()
  or exists (select 1 from public.trips t where t.id = bookings.trip_id and t.driver_user_id = auth.uid())
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'super_admin')
);
create policy "bookings insert self/staff" on public.bookings for insert to authenticated with check (
  passenger_user_id = auth.uid() or public.has_role(auth.uid(),'park_staff') or public.has_role(auth.uid(),'park_admin')
);
create policy "bookings update staff" on public.bookings for update to authenticated using (
  passenger_user_id = auth.uid()
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'super_admin')
);

-- booking_passengers
create table public.booking_passengers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  full_name text not null,
  phone text,
  seat_no int not null,
  checked_in boolean not null default false
);
grant select, insert, update, delete on public.booking_passengers to authenticated;
grant all on public.booking_passengers to service_role;
alter table public.booking_passengers enable row level security;
create policy "booking_passengers read" on public.booking_passengers for select to authenticated using (
  exists (
    select 1 from public.bookings b where b.id = booking_passengers.booking_id and (
      b.passenger_user_id = auth.uid()
      or public.has_role(auth.uid(),'park_staff')
      or public.has_role(auth.uid(),'park_admin')
      or public.has_role(auth.uid(),'super_admin')
    )
  )
);
create policy "booking_passengers insert" on public.booking_passengers for insert to authenticated with check (
  exists (
    select 1 from public.bookings b where b.id = booking_passengers.booking_id and (
      b.passenger_user_id = auth.uid() or public.has_role(auth.uid(),'park_staff') or public.has_role(auth.uid(),'park_admin')
    )
  )
);
create policy "booking_passengers update" on public.booking_passengers for update to authenticated using (
  public.has_role(auth.uid(),'park_staff') or public.has_role(auth.uid(),'park_admin') or public.has_role(auth.uid(),'super_admin')
);

-- waybills
create table public.waybills (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  sender_user_id uuid references auth.users(id) on delete set null,
  sender_name text not null,
  sender_phone text not null,
  sender_address text,
  receiver_name text not null,
  receiver_phone text not null,
  receiver_address text,
  description text,
  weight_kg numeric(6,2) not null,
  fee int not null,
  from_city text not null,
  to_city text not null,
  trip_id uuid references public.trips(id) on delete set null,
  driver_user_id uuid references auth.users(id) on delete set null,
  status public.waybill_status not null default 'registered',
  created_at timestamptz not null default now()
);
grant select, insert, update on public.waybills to authenticated;
grant all on public.waybills to service_role;
alter table public.waybills enable row level security;
create policy "waybills read" on public.waybills for select to authenticated using (
  sender_user_id = auth.uid()
  or driver_user_id = auth.uid()
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'super_admin')
);
create policy "waybills insert" on public.waybills for insert to authenticated with check (
  sender_user_id = auth.uid() or public.has_role(auth.uid(),'park_staff')
);
create policy "waybills update" on public.waybills for update to authenticated using (
  driver_user_id = auth.uid()
  or public.has_role(auth.uid(),'park_staff')
  or public.has_role(auth.uid(),'park_admin')
  or public.has_role(auth.uid(),'super_admin')
);

-- waybill_events
create table public.waybill_events (
  id uuid primary key default gen_random_uuid(),
  waybill_id uuid not null references public.waybills(id) on delete cascade,
  status public.waybill_status not null,
  note text,
  at timestamptz not null default now()
);
grant select, insert on public.waybill_events to authenticated;
grant all on public.waybill_events to service_role;
alter table public.waybill_events enable row level security;
create policy "waybill_events read" on public.waybill_events for select to authenticated using (
  exists (
    select 1 from public.waybills w where w.id = waybill_events.waybill_id and (
      w.sender_user_id = auth.uid()
      or w.driver_user_id = auth.uid()
      or public.has_role(auth.uid(),'park_staff')
      or public.has_role(auth.uid(),'park_admin')
      or public.has_role(auth.uid(),'super_admin')
    )
  )
);

-- trip seat trigger
create or replace function public.bump_trip_seats()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (TG_OP = 'INSERT') then
    update public.trips set seats_taken = seats_taken + coalesce(array_length(new.seats,1),0) where id = new.trip_id;
  elsif (TG_OP = 'UPDATE') then
    if old.status <> 'cancelled' and new.status = 'cancelled' then
      update public.trips set seats_taken = greatest(0, seats_taken - coalesce(array_length(new.seats,1),0)) where id = new.trip_id;
    end if;
  end if;
  return new;
end; $$;
create trigger trg_bump_trip_seats after insert or update on public.bookings for each row execute function public.bump_trip_seats();

-- waybill event trigger
create or replace function public.log_waybill_event()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (TG_OP = 'INSERT') then
    insert into public.waybill_events (waybill_id, status, note) values (new.id, new.status, 'Created');
  elsif (TG_OP = 'UPDATE' and old.status is distinct from new.status) then
    insert into public.waybill_events (waybill_id, status) values (new.id, new.status);
  end if;
  return new;
end; $$;
create trigger trg_log_waybill_event after insert or update on public.waybills for each row execute function public.log_waybill_event();

-- ============================================================
-- Seed data
-- ============================================================
insert into public.routes (origin, destination, distance_km, duration_hrs, base_fare) values
  ('Jos','Abuja',280,4.0,8500),
  ('Abuja','Jos',280,4.0,8500);

insert into public.parks (name, address, manager_name, phone, status) values
  ('Jos Main Park','Bauchi Rd, Jos North','Yakubu Dung','+234 803 111 0001','approved'),
  ('Bukuru Terminal','Bukuru Expressway, Jos South','Comfort Pam','+234 803 222 0002','approved'),
  ('Terminus Motor Park','Ahmadu Bello Way, Jos','Ibrahim Lar','+234 803 333 0003','approved');

do $$
declare
  r_jos uuid; r_abj uuid; p_main uuid; d date;
begin
  select id into r_jos from public.routes where origin='Jos' and destination='Abuja';
  select id into r_abj from public.routes where origin='Abuja' and destination='Jos';
  select id into p_main from public.parks where name='Jos Main Park';
  for i in 0..3 loop
    d := (now()::date + i);
    insert into public.trips (route_id, park_id, depart_at, arrive_at, fare, capacity) values
      (r_jos, p_main, (d + time '06:00')::timestamptz, (d + time '10:00')::timestamptz, 9000, 7),
      (r_jos, p_main, (d + time '08:30')::timestamptz, (d + time '12:30')::timestamptz, 9000, 14),
      (r_jos, p_main, (d + time '11:00')::timestamptz, (d + time '15:00')::timestamptz, 9500, 7),
      (r_jos, p_main, (d + time '14:00')::timestamptz, (d + time '18:00')::timestamptz, 9500, 14),
      (r_abj, p_main, (d + time '06:00')::timestamptz, (d + time '10:00')::timestamptz, 9000, 7),
      (r_abj, p_main, (d + time '11:00')::timestamptz, (d + time '15:00')::timestamptz, 9000, 14);
  end loop;
end $$;
