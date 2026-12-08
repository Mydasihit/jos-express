import type { Client } from "pg";

/**
 * Fixed UUIDs for the seed dataset so tests can reference known ids
 * without querying first. One user per RBAC role, plus a couple of
 * cross-park actors for negative tests.
 */
export const SEED = {
  users: {
    superAdmin: "11111111-1111-1111-1111-111111111111",
    parkAdminA: "22222222-2222-2222-2222-222222222222",
    parkAdminB: "22222222-2222-2222-2222-2222222222bb",
    staffA: "33333333-3333-3333-3333-333333333333",
    staffB: "33333333-3333-3333-3333-3333333333bb",
    driverA: "44444444-4444-4444-4444-444444444444",
    driverB: "44444444-4444-4444-4444-4444444444bb",
    passenger: "55555555-5555-5555-5555-555555555555",
    otherPassenger: "55555555-5555-5555-5555-5555555555bb",
  },
  parks: {
    parkA: "aaaaaaa1-0000-0000-0000-000000000001",
    parkB: "aaaaaaa2-0000-0000-0000-000000000002",
    pendingPark: "aaaaaaa3-0000-0000-0000-000000000003",
  },
  routes: {
    josAbuja: "bbbbbbb1-0000-0000-0000-000000000001",
  },
  vehicles: {
    vehicleA: "ccccccc1-0000-0000-0000-000000000001",
    vehicleB: "ccccccc2-0000-0000-0000-000000000002",
  },
  trips: {
    scheduledA: "ddddddd1-0000-0000-0000-000000000001",
    completedB: "ddddddd2-0000-0000-0000-000000000002",
  },
  bookings: {
    passengerA: "eeeeeee1-0000-0000-0000-000000000001",
    otherPassengerB: "eeeeeee2-0000-0000-0000-000000000002",
  },
  waybills: {
    passengerToDriverA: "fffffff1-0000-0000-0000-000000000001",
  },
} as const;

/**
 * Insert (or replace) a full RBAC dataset. Safe to call in beforeAll —
 * the tearDown helper below removes everything by id so a rerun starts
 * from a clean slate.
 *
 * Requires the connection to have privileges to write to the auth
 * schema (CI uses the pooled postgres role). If your local psql role
 * cannot touch auth.users the seed insert will fail with a clear error.
 */
export async function seedRbacFixtures(client: Client): Promise<void> {
  await tearDownRbacFixtures(client);

  const u = SEED.users;
  const users: Array<{ id: string; email: string }> = [
    { id: u.superAdmin, email: "super@josx.test" },
    { id: u.parkAdminA, email: "admin-a@josx.test" },
    { id: u.parkAdminB, email: "admin-b@josx.test" },
    { id: u.staffA, email: "staff-a@josx.test" },
    { id: u.staffB, email: "staff-b@josx.test" },
    { id: u.driverA, email: "driver-a@josx.test" },
    { id: u.driverB, email: "driver-b@josx.test" },
    { id: u.passenger, email: "pax@josx.test" },
    { id: u.otherPassenger, email: "pax-other@josx.test" },
  ];

  await client.query(
    `insert into auth.users (id, instance_id, aud, role, email,
       encrypted_password, email_confirmed_at, created_at, updated_at,
       raw_app_meta_data, raw_user_meta_data, is_super_admin)
     select v.id::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
            'authenticated', 'authenticated', v.email,
            crypt('test-password', gen_salt('bf')), now(), now(), now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            '{"full_name":"Test User"}'::jsonb, false
     from jsonb_to_recordset($1::jsonb) as v(id text, email text)`,
    [JSON.stringify(users)],
  );

  // Profiles (mirrors the handle_new_user trigger, which is defined but
  // not attached to auth.users, so we do it here.)
  await client.query(
    `insert into public.profiles (id, full_name, phone)
     select v.id::uuid, v.full_name, v.phone
     from jsonb_to_recordset($1::jsonb) as v(id text, full_name text, phone text)
     on conflict (id) do nothing`,
    [
      JSON.stringify([
        { id: u.superAdmin, full_name: "Super Admin", phone: "+2340000000001" },
        { id: u.parkAdminA, full_name: "Park Admin A", phone: "+2340000000002" },
        { id: u.parkAdminB, full_name: "Park Admin B", phone: "+2340000000003" },
        { id: u.staffA, full_name: "Staff A", phone: "+2340000000004" },
        { id: u.staffB, full_name: "Staff B", phone: "+2340000000005" },
        { id: u.driverA, full_name: "Driver A", phone: "+2340000000006" },
        { id: u.driverB, full_name: "Driver B", phone: "+2340000000007" },
        { id: u.passenger, full_name: "Passenger", phone: "+2340000000008" },
        { id: u.otherPassenger, full_name: "Other Passenger", phone: "+2340000000009" },
      ]),
    ],
  );

  // Roles — every user gets 'passenger' plus their operational role.
  const roleRows: Array<{ user_id: string; role: string }> = [
    { user_id: u.superAdmin, role: "super_admin" },
    { user_id: u.parkAdminA, role: "park_admin" },
    { user_id: u.parkAdminB, role: "park_admin" },
    { user_id: u.staffA, role: "park_staff" },
    { user_id: u.staffB, role: "park_staff" },
    { user_id: u.driverA, role: "driver" },
    { user_id: u.driverB, role: "driver" },
    ...Object.values(u).map((id) => ({ user_id: id, role: "passenger" })),
  ];
  await client.query(
    `insert into public.user_roles (user_id, role)
     select v.user_id::uuid, v.role::app_role
     from jsonb_to_recordset($1::jsonb) as v(user_id text, role text)
     on conflict (user_id, role) do nothing`,
    [JSON.stringify(roleRows)],
  );

  const p = SEED.parks;
  await client.query(
    `insert into public.parks (id, name, address, manager_name, phone, status) values
       ($1, 'Jos Main Park', 'Bauchi Rd, Jos', 'Manager A', '+2348030000001', 'approved'),
       ($2, 'Bukuru Terminal', 'Bukuru Expy, Jos South', 'Manager B', '+2348030000002', 'approved'),
       ($3, 'Terminus Motor Park', 'Ahmadu Bello Way', 'Manager C', '+2348030000003', 'pending')`,
    [p.parkA, p.parkB, p.pendingPark],
  );

  await client.query(
    `insert into public.park_staff (user_id, park_id, staff_role, status) values
       ($1, $3, 'counter', 'active'),
       ($2, $4, 'counter', 'active')`,
    [u.staffA, u.staffB, p.parkA, p.parkB],
  );

  await client.query(
    `insert into public.drivers (user_id, park_id, license_no, verification, onboarding_paid) values
       ($1, $3, 'LIC-A', 'verified', true),
       ($2, $4, 'LIC-B', 'verified', true)`,
    [u.driverA, u.driverB, p.parkA, p.parkB],
  );

  const v = SEED.vehicles;
  await client.query(
    `insert into public.vehicles (id, plate, type, capacity, status, park_id, driver_user_id) values
       ($1, 'PLT-AAA-01', 'Sienna 7-seater', 7, 'verified', $3, $5),
       ($2, 'PLT-BBB-02', 'Hiace 14-seater', 14, 'verified', $4, $6)`,
    [v.vehicleA, v.vehicleB, p.parkA, p.parkB, u.driverA, u.driverB],
  );

  const r = SEED.routes;
  await client.query(
    `insert into public.routes (id, origin, destination, base_fare, duration_hrs, active) values
       ($1, 'Jos', 'Abuja', 8500, 4.0, true)`,
    [r.josAbuja],
  );

  const t = SEED.trips;
  await client.query(
    `insert into public.trips (id, route_id, park_id, driver_user_id, vehicle_id,
       depart_at, arrive_at, fare, booking_fee, capacity, seats_taken, status) values
       ($1, $3, $5, $7, $9,  now() + interval '1 day', now() + interval '1 day 4 hours',
        9000, 500, 7, 0, 'scheduled'),
       ($2, $3, $6, $8, $10, now() - interval '2 days', now() - interval '2 days' + interval '4 hours',
        9000, 500, 14, 2, 'completed')`,
    [
      t.scheduledA,
      t.completedB,
      r.josAbuja,
      p.parkA,
      p.parkB,
      u.driverA,
      u.driverB,
      v.vehicleA,
      v.vehicleB,
    ],
  );

  const b = SEED.bookings;
  await client.query(
    `insert into public.bookings (id, reference, trip_id, passenger_user_id,
       seats, total, status, channel) values
       ($1, 'JOS-AAA111', $3, $5, ARRAY[1,2]::int[], 18000, 'paid', 'online'),
       ($2, 'JOS-BBB222', $4, $6, ARRAY[3]::int[],    9000,  'completed', 'online')`,
    [b.passengerA, b.otherPassengerB, t.scheduledA, t.completedB, u.passenger, u.otherPassenger],
  );

  await client.query(
    `insert into public.booking_passengers (booking_id, full_name, phone, seat_no) values
       ($1, 'Passenger', '+2340000000008', 1),
       ($1, 'Passenger +1', '+2340000000018', 2),
       ($2, 'Other Passenger', '+2340000000009', 3)`,
    [b.passengerA, b.otherPassengerB],
  );

  const w = SEED.waybills;
  await client.query(
    `insert into public.waybills (id, code, sender_user_id, sender_name, sender_phone,
       receiver_name, receiver_phone, weight_kg, fee, from_city, to_city,
       trip_id, driver_user_id, status) values
       ($1, 'WAY-XYZ001', $2, 'Passenger', '+2340000000008',
        'Receiver', '+2349999999999', 5.0, 3000, 'Jos', 'Abuja',
        $3, $4, 'registered')`,
    [w.passengerToDriverA, u.passenger, t.scheduledA, u.driverA],
  );
}

/**
 * Remove every row this fixture set installs, in FK-safe order. Also
 * removes the auth users so reruns don't collide on primary keys.
 */
export async function tearDownRbacFixtures(client: Client): Promise<void> {
  const userIds = Object.values(SEED.users);
  const parkIds = Object.values(SEED.parks);
  const vehicleIds = Object.values(SEED.vehicles);
  const tripIds = Object.values(SEED.trips);
  const bookingIds = Object.values(SEED.bookings);
  const waybillIds = Object.values(SEED.waybills);
  const routeIds = Object.values(SEED.routes);

  await client.query(`delete from public.waybill_events where waybill_id = ANY($1::uuid[])`, [
    waybillIds,
  ]);
  await client.query(`delete from public.waybills where id = ANY($1::uuid[])`, [waybillIds]);
  await client.query(`delete from public.booking_passengers where booking_id = ANY($1::uuid[])`, [
    bookingIds,
  ]);
  await client.query(`delete from public.bookings where id = ANY($1::uuid[])`, [bookingIds]);
  await client.query(`delete from public.trips where id = ANY($1::uuid[])`, [tripIds]);
  await client.query(`delete from public.vehicles where id = ANY($1::uuid[])`, [vehicleIds]);
  await client.query(`delete from public.drivers where user_id = ANY($1::uuid[])`, [userIds]);
  await client.query(`delete from public.park_staff where user_id = ANY($1::uuid[])`, [userIds]);
  await client.query(`delete from public.routes where id = ANY($1::uuid[])`, [routeIds]);
  await client.query(`delete from public.parks where id = ANY($1::uuid[])`, [parkIds]);
  await client.query(`delete from public.user_roles where user_id = ANY($1::uuid[])`, [userIds]);
  await client.query(`delete from public.profiles where id = ANY($1::uuid[])`, [userIds]);
  await client.query(`delete from auth.users where id = ANY($1::uuid[])`, [userIds]);
}
