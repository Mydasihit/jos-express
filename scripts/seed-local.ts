// Seed a LOCAL Supabase with what the pilot needs to run end-to-end:
// a super admin, the pilot park, Jos ⇄ Abuja routes and 3 days of
// Jos → Abuja departures. Safe to run any number of times.
//
//   bun run db:seed
//
// Reads SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from the environment, or
// asks the Supabase CLI (`supabase status`) for the local values.
// Refuses to run against anything that is not localhost.

import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { PILOT, addDays, lagosToday } from "../src/lib/pilot.config";

// Local-only test login. Never use these values anywhere else.
export const LOCAL_ADMIN = {
  email: process.env.LOCAL_ADMIN_EMAIL ?? "admin@josexpress.local",
  password: process.env.LOCAL_ADMIN_PASSWORD ?? "local-admin-only-1234",
};
export const PILOT_PARK = {
  name: "Ngo Talatu Jang Park",
  address: "Jos, Plateau State",
};
const DAYS = 3;
const DEPART_TIME = "09:00";

function localEnv() {
  let url = process.env.SUPABASE_URL;
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const raw = execSync("bunx supabase status -o json", { encoding: "utf8" });
    const s = JSON.parse(raw.slice(raw.indexOf("{")));
    url = s.API_URL;
    key = s.SERVICE_ROLE_KEY;
  }
  if (!url || !key) throw new Error("Local Supabase is not running. Run: bunx supabase start");
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(`Refusing to seed a non-local database (${host}).`);
  }
  return { url, key };
}

async function main() {
  const { url, key } = localEnv();
  const sb = createClient(url, key, { auth: { persistSession: false } });

  // 1. Super admin
  const { data: list, error: listErr } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (listErr) throw listErr;
  let admin = list.users.find((u) => u.email === LOCAL_ADMIN.email);
  if (!admin) {
    const { data, error } = await sb.auth.admin.createUser({
      email: LOCAL_ADMIN.email,
      password: LOCAL_ADMIN.password,
      email_confirm: true,
      user_metadata: { full_name: "Local Admin" },
    });
    if (error) throw error;
    admin = data.user;
  }
  const { error: roleErr } = await sb
    .from("user_roles")
    .upsert({ user_id: admin.id, role: "super_admin" }, { onConflict: "user_id,role" });
  if (roleErr) throw roleErr;

  // 2. Park
  let { data: park } = await sb
    .from("parks")
    .select("id")
    .eq("name", PILOT_PARK.name)
    .maybeSingle();
  if (!park) {
    const { data, error } = await sb
      .from("parks")
      .insert({ ...PILOT_PARK, status: "approved" })
      .select("id")
      .single();
    if (error) throw error;
    park = data;
  }

  // 3. Routes
  const routeIds: Record<string, string> = {};
  for (const [origin, destination] of [
    ["Jos", "Abuja"],
    ["Abuja", "Jos"],
  ]) {
    const { data, error } = await sb
      .from("routes")
      .upsert(
        {
          origin,
          destination,
          distance_km: 280,
          duration_hrs: 4,
          base_fare: PILOT.fare,
          active: true,
        },
        { onConflict: "origin,destination" },
      )
      .select("id")
      .single();
    if (error) throw error;
    routeIds[`${origin}-${destination}`] = data.id;
  }

  // 4. Departures: Jos → Abuja at 9:00 Lagos for the next DAYS days
  const routeId = routeIds["Jos-Abuja"];
  const today = lagosToday();
  const wanted = Array.from({ length: DAYS }, (_, i) =>
    new Date(`${addDays(today, i + 1)}T${DEPART_TIME}:00+01:00`).toISOString(),
  );
  const { data: existing, error: exErr } = await sb
    .from("trips")
    .select("depart_at")
    .eq("route_id", routeId)
    .in("depart_at", wanted);
  if (exErr) throw exErr;
  const have = new Set((existing ?? []).map((t) => new Date(t.depart_at).toISOString()));
  const rows = wanted
    .filter((d) => !have.has(d))
    .map((d) => ({
      route_id: routeId,
      park_id: park!.id,
      depart_at: d,
      arrive_at: new Date(new Date(d).getTime() + 4 * 3_600_000).toISOString(),
      fare: PILOT.fare,
      booking_fee: 0,
      capacity: PILOT.capacity,
      guaranteed: true,
      dropoff_point: PILOT.abujaDropoff,
      status: "scheduled" as const,
    }));
  if (rows.length) {
    const { error } = await sb.from("trips").insert(rows);
    if (error) throw error;
  }

  console.log(
    `Seeded: admin ${LOCAL_ADMIN.email}, park "${PILOT_PARK.name}", 2 routes, ` +
      `${rows.length} new departure(s) (${wanted.length - rows.length} already there).`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
