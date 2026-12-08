import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Client } from "pg";
import { SEED, seedRbacFixtures, tearDownRbacFixtures } from "./fixtures";
import { asRole, countAsRole, expectWriteBlocked } from "./helpers";

const connectionString =
  process.env.DATABASE_URL ??
  (process.env.PGHOST
    ? `postgresql://${encodeURIComponent(process.env.PGUSER ?? "postgres")}:${encodeURIComponent(
        process.env.PGPASSWORD ?? "",
      )}@${process.env.PGHOST}:${process.env.PGPORT ?? 5432}/${process.env.PGDATABASE ?? "postgres"}`
    : undefined);

let skip = !connectionString;
const client = new Client(
  connectionString ? { connectionString, ssl: { rejectUnauthorized: false } } : undefined,
);

beforeAll(async () => {
  if (skip) return;
  await client.connect();
  // These tests need to seed auth.users and mutate public tables. On a
  // restricted local role that isn't possible — skip cleanly instead of
  // failing so `bun test:security` still works for contributors.
  try {
    await client.query(`select 1 from auth.users limit 1`);
    await client.query(`select 1 from public.waybill_events limit 1`);
  } catch {
    skip = true;
    await client.end();
    return;
  }
  await seedRbacFixtures(client);
});
afterAll(async () => {
  if (skip) return;
  await tearDownRbacFixtures(client);
  await client.end();
});

// Skip individual tests at runtime once the beforeAll probe has run.
beforeEach((ctx) => {
  if (skip) ctx.skip();
});
const d = describe;

d("RLS: parks", () => {
  it("anon sees approved parks only, and cannot see phone/manager_name", async () => {
    const count = await countAsRole(
      client,
      { role: "anon" },
      `select id from public.parks where id = ANY($1::uuid[])`,
      [[SEED.parks.parkA, SEED.parks.parkB, SEED.parks.pendingPark]],
    );
    expect(count).toBe(2);

    await asRole(client, { role: "anon" }, async (tx) => {
      await expect(
        tx.query(`select phone from public.parks where id = $1`, [SEED.parks.parkA]),
      ).rejects.toThrow(/permission denied/i);
    });
  });

  it("super_admin can read pending parks and manager contact", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.superAdmin },
      `select id from public.parks where id = $1`,
      [SEED.parks.pendingPark],
    );
    expect(count).toBe(1);
  });

  it("passenger cannot write to parks", async () => {
    const msg = await expectWriteBlocked(
      client,
      { role: "authenticated", userId: SEED.users.passenger },
      `insert into public.parks (name, address) values ('Rogue Park', 'Nowhere')`,
    );
    expect(msg).toMatch(/row-level security|permission denied/i);
  });
});

d("RLS: user_roles", () => {
  it("passenger sees only their own roles", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.passenger },
      `select role from public.user_roles`,
    );
    // passenger role only
    expect(count).toBe(1);
  });

  it("super_admin sees every seeded role row", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.superAdmin },
      `select role from public.user_roles where user_id = ANY($1::uuid[])`,
      [Object.values(SEED.users)],
    );
    expect(count).toBeGreaterThanOrEqual(Object.values(SEED.users).length);
  });

  it("passenger cannot escalate themselves to super_admin", async () => {
    const msg = await expectWriteBlocked(
      client,
      { role: "authenticated", userId: SEED.users.passenger },
      `insert into public.user_roles (user_id, role) values ($1, 'super_admin')`,
      [SEED.users.passenger],
    );
    expect(msg).toMatch(/row-level security|permission denied/i);
  });
});

d("RLS: bookings and passengers", () => {
  it("passenger sees only their own bookings", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.passenger },
      `select id from public.bookings where id = ANY($1::uuid[])`,
      [[SEED.bookings.passengerA, SEED.bookings.otherPassengerB]],
    );
    expect(count).toBe(1);
  });

  it("park_staff can see bookings across passengers", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.staffA },
      `select id from public.bookings where id = ANY($1::uuid[])`,
      [[SEED.bookings.passengerA, SEED.bookings.otherPassengerB]],
    );
    expect(count).toBe(2);
  });

  it("passenger cannot read another passenger's booking_passengers", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.passenger },
      `select id from public.booking_passengers where booking_id = $1`,
      [SEED.bookings.otherPassengerB],
    );
    expect(count).toBe(0);
  });
});

d("RLS: trips", () => {
  it("anon can read scheduled trips but not completed ones", async () => {
    const scheduled = await countAsRole(
      client,
      { role: "anon" },
      `select id from public.trips where id = $1`,
      [SEED.trips.scheduledA],
    );
    const completed = await countAsRole(
      client,
      { role: "anon" },
      `select id from public.trips where id = $1`,
      [SEED.trips.completedB],
    );
    expect(scheduled).toBe(1);
    expect(completed).toBe(0);
  });

  it("driver of the trip can read their completed trip", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.driverB },
      `select id from public.trips where id = $1`,
      [SEED.trips.completedB],
    );
    expect(count).toBe(1);
  });

  it("another driver cannot update someone else's trip", async () => {
    const msg = await expectWriteBlocked(
      client,
      { role: "authenticated", userId: SEED.users.driverB },
      `update public.trips set status = 'cancelled' where id = $1`,
      [SEED.trips.scheduledA],
    );
    expect(msg).toMatch(/row-level security|permission denied|expected write/i);
  });
});

d("RLS: waybills", () => {
  it("sender can read their own waybill", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.passenger },
      `select id from public.waybills where id = $1`,
      [SEED.waybills.passengerToDriverA],
    );
    expect(count).toBe(1);
  });

  it("assigned driver can read the waybill", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.driverA },
      `select id from public.waybills where id = $1`,
      [SEED.waybills.passengerToDriverA],
    );
    expect(count).toBe(1);
  });

  it("unrelated passenger cannot read the waybill", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.otherPassenger },
      `select id from public.waybills where id = $1`,
      [SEED.waybills.passengerToDriverA],
    );
    expect(count).toBe(0);
  });
});

d("RLS: profiles", () => {
  it("users only see their own profile row", async () => {
    const count = await countAsRole(
      client,
      { role: "authenticated", userId: SEED.users.driverA },
      `select id from public.profiles`,
    );
    expect(count).toBe(1);
  });
});

d("RBAC: private.has_role behaves as expected on seed users", () => {
  it("recognises super_admin", async () => {
    const { rows } = await client.query(
      `select private.has_role($1::uuid, 'super_admin'::app_role) as ok`,
      [SEED.users.superAdmin],
    );
    expect(rows[0].ok).toBe(true);
  });

  it("denies driver A the super_admin role", async () => {
    const { rows } = await client.query(
      `select private.has_role($1::uuid, 'super_admin'::app_role) as ok`,
      [SEED.users.driverA],
    );
    expect(rows[0].ok).toBe(false);
  });
});
