// Before the suite: make sure the pilot park and routes exist, and create a
// throwaway super admin with a random password. After: delete that admin.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { PILOT } from "../../src/lib/pilot.config";

export const PILOT_PARK = { name: "Ngo Talatu Jang Park", address: "Jos, Plateau State" };

export default async function globalSetup() {
  const sb = db();
  for (const [origin, destination] of [
    ["Jos", "Abuja"],
    ["Abuja", "Jos"],
  ]) {
    const { error } = await sb.from("routes").upsert(
      {
        origin,
        destination,
        distance_km: 280,
        duration_hrs: 4,
        base_fare: PILOT.fare,
        active: true,
      },
      { onConflict: "origin,destination", ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  const { data: park } = await sb
    .from("parks")
    .select("id")
    .eq("name", PILOT_PARK.name)
    .maybeSingle();
  if (!park) {
    const { error } = await sb.from("parks").insert({ ...PILOT_PARK, status: "approved" });
    if (error) throw error;
  }

  // Remove admins left behind by a run that was cut off before teardown.
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  for (const u of list?.users ?? []) {
    if (/^e2e-admin-[0-9a-f]+@josexpress\.test$/.test(u.email ?? "")) {
      await sb.auth.admin.deleteUser(u.id);
    }
  }

  const email = `e2e-admin-${randomBytes(4).toString("hex")}@josexpress.test`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "E2E Admin" },
  });
  if (error) throw error;
  const { error: rErr } = await sb
    .from("user_roles")
    .insert({ user_id: data.user.id, role: "super_admin" });
  if (rErr) throw rErr;
  process.env.E2E_ADMIN_EMAIL = email;
  process.env.E2E_ADMIN_PASSWORD = password;

  return async () => {
    await sb.auth.admin.deleteUser(data.user.id);
  };
}
