import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";

const connectionString =
  process.env.DATABASE_URL ??
  (process.env.PGHOST
    ? `postgresql://${encodeURIComponent(process.env.PGUSER ?? "postgres")}:${encodeURIComponent(
        process.env.PGPASSWORD ?? "",
      )}@${process.env.PGHOST}:${process.env.PGPORT ?? 5432}/${process.env.PGDATABASE ?? "postgres"}`
    : undefined);

const skip = !connectionString;
const client = new Client(
  connectionString
    ? { connectionString, ssl: { rejectUnauthorized: false } }
    : undefined,
);

beforeAll(async () => {
  if (skip) return;
  await client.connect();
});
afterAll(async () => {
  if (skip) return;
  await client.end();
});

const d = skip ? describe.skip : describe;

d("RBAC: role helper", () => {
  it("private.has_role exists, is SECURITY DEFINER, and pins search_path", async () => {
    const { rows } = await client.query(`
      select p.prosecdef, p.proconfig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'has_role'
    `);
    expect(rows.length).toBe(1);
    expect(rows[0].prosecdef).toBe(true);
    const config: string[] = rows[0].proconfig ?? [];
    expect(config.some((c) => c.toLowerCase().startsWith("search_path="))).toBe(true);
  });

  it("public.has_role is NOT exposed via the Data API", async () => {
    const { rows } = await client.query(`
      select 1 from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'has_role'
    `);
    expect(rows.length).toBe(0);
  });

  it("anon / authenticated have no EXECUTE grant on private.has_role", async () => {
    const { rows } = await client.query(`
      select coalesce(p.proacl::text, '') as acl
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'has_role'
    `);
    const acl = rows[0]?.acl ?? "";
    expect(acl).not.toMatch(/\banon=/);
    expect(acl).not.toMatch(/\bauthenticated=/);
  });
});

d("search_path: SECURITY DEFINER hardening", () => {
  it("every SECURITY DEFINER function in public/private pins search_path", async () => {
    const { rows } = await client.query(`
      select n.nspname, p.proname, p.proconfig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef = true
        and n.nspname in ('public','private')
    `);
    const offenders = rows.filter((r) => {
      const cfg: string[] = r.proconfig ?? [];
      return !cfg.some((c) => c.toLowerCase().startsWith("search_path="));
    });
    expect(
      offenders,
      `SECURITY DEFINER functions missing SET search_path: ${offenders
        .map((o) => `${o.nspname}.${o.proname}`)
        .join(", ")}`,
    ).toEqual([]);
  });
});

d("RBAC: parks contact data is locked down", () => {
  it("anon and authenticated cannot SELECT parks.phone or parks.manager_name", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const col of ["phone", "manager_name"]) {
        const { rows } = await client.query(
          `select has_column_privilege($1, 'public.parks', $2, 'SELECT') as can`,
          [role, col],
        );
        expect(rows[0].can, `${role} should not read parks.${col}`).toBe(false);
      }
    }
  });

  it("anon and authenticated CAN read the public parks columns", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const col of ["id", "name", "address", "status"]) {
        const { rows } = await client.query(
          `select has_column_privilege($1, 'public.parks', $2, 'SELECT') as can`,
          [role, col],
        );
        expect(rows[0].can, `${role} should read parks.${col}`).toBe(true);
      }
    }
  });

  it("private.get_park_contact exists and is not exposed to anon/authenticated", async () => {
    const { rows } = await client.query(`
      select 1 from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'get_park_contact'
    `);
    expect(rows.length).toBe(1);

    const { rows: aclRows } = await client.query(`
      select coalesce(p.proacl::text, '') as acl
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'get_park_contact'
    `);
    const acl = aclRows[0]?.acl ?? "";
    expect(acl).not.toMatch(/\banon=/);
    expect(acl).not.toMatch(/\bauthenticated=/);
  });
});

d("RLS: required tables have RLS enabled", () => {
  const required = [
    "parks",
    "profiles",
    "user_roles",
    "drivers",
    "park_staff",
    "vehicles",
    "routes",
    "trips",
    "bookings",
    "booking_passengers",
    "waybills",
    "waybill_events",
  ];
  it.each(required)("public.%s has RLS enabled", async (table) => {
    const { rows } = await client.query(
      `select relrowsecurity from pg_class
       where oid = ('public.' || $1)::regclass`,
      [table],
    );
    expect(rows[0]?.relrowsecurity, `RLS must be enabled on public.${table}`).toBe(true);
  });
});