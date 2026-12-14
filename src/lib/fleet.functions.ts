// Super-admin: the vehicle and driver registers. Writes use the service role
// after a super_admin check on user_roles (has_role is not callable over the API).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { toIntlPhone } from "./pilot.config";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Forbidden");
}

async function admin(): Promise<any> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const friendly = (msg: string) =>
  /vehicles_plate_key/.test(msg)
    ? "A vehicle with that plate number already exists."
    : /drivers_user_id_key/.test(msg)
      ? "That account is already linked to another driver."
      : msg;

export type VehicleStatus = "verified" | "pending" | "maintenance";
export type VehicleRow = {
  id: string;
  plate: string;
  type: string;
  make_model: string | null;
  capacity: number;
  front_seats: number;
  seats_per_row: number;
  status: VehicleStatus;
  park_id: string | null;
  park_name: string | null;
  notes: string | null;
  upcoming: number;
};

export type DriverRow = {
  id: string;
  full_name: string;
  phone: string | null;
  license_no: string | null;
  park_id: string | null;
  park_name: string | null;
  default_vehicle_id: string | null;
  vehicle_plate: string | null;
  active: boolean;
  has_login: boolean;
  login_email: string | null;
  upcoming: number;
};

/** Vehicles, drivers and parks for the admin pages and pickers. */
export const adminFleetFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const now = new Date().toISOString();
    const [v, d, p, t] = await Promise.all([
      sb
        .from("vehicles")
        .select(
          "id, plate, type, make_model, capacity, front_seats, seats_per_row, status, park_id, notes, parks(name)",
        )
        .order("created_at", { ascending: false }),
      sb
        .from("drivers")
        .select(
          "id, user_id, full_name, phone, license_no, park_id, default_vehicle_id, active, parks(name), vehicles:default_vehicle_id(plate)",
        )
        .order("created_at", { ascending: false }),
      sb.from("parks").select("id, name").order("name"),
      sb
        .from("trips")
        .select("vehicle_id, driver_id")
        .gt("depart_at", now)
        .neq("status", "cancelled"),
    ]);
    for (const r of [v, d, p, t]) if (r.error) throw new Error(r.error.message);
    const count = (key: "vehicle_id" | "driver_id", id: string) =>
      (t.data ?? []).filter((x: any) => x[key] === id).length;
    const userIds = (d.data ?? []).map((x: any) => x.user_id).filter(Boolean);
    const { data: profs } = userIds.length
      ? await sb.from("profiles").select("id, email").in("id", userIds)
      : { data: [] };
    const emailOf = new Map((profs ?? []).map((x: any) => [x.id, x.email]));
    const vehicles: VehicleRow[] = (v.data ?? []).map((x: any) => ({
      ...x,
      park_name: x.parks?.name ?? null,
      upcoming: count("vehicle_id", x.id),
    }));
    const drivers: DriverRow[] = (d.data ?? []).map((x: any) => ({
      id: x.id,
      full_name: x.full_name ?? "",
      phone: x.phone,
      license_no: x.license_no,
      park_id: x.park_id,
      park_name: x.parks?.name ?? null,
      default_vehicle_id: x.default_vehicle_id,
      vehicle_plate: x.vehicles?.plate ?? null,
      active: x.active,
      has_login: !!x.user_id,
      login_email: x.user_id ? (emailOf.get(x.user_id) ?? null) : null,
      upcoming: count("driver_id", x.id),
    }));
    return { vehicles, drivers, parks: (p.data ?? []) as Array<{ id: string; name: string }> };
  });

const vehicleInput = z
  .object({
    id: z.string().uuid().optional(),
    plate: z
      .string()
      .trim()
      .min(3)
      .max(20)
      .transform((s) => s.toUpperCase().replace(/\s+/g, " ")),
    type: z.string().trim().min(2).max(40),
    make_model: z.string().trim().max(60).nullable().optional(),
    capacity: z.number().int().min(1).max(100),
    front_seats: z.number().int().min(0).max(3),
    seats_per_row: z.number().int().min(1).max(6),
    status: z.enum(["verified", "pending", "maintenance"]),
    park_id: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .refine((v) => v.front_seats <= v.capacity, {
    message: "Front seats can't be more than the total seats",
  });

export const adminUpsertVehicleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => vehicleInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { id, ...row } = data;
    const clean = {
      ...row,
      make_model: row.make_model || null,
      park_id: row.park_id || null,
      notes: row.notes || null,
    };
    if (id) {
      // Never shrink below seats already sold on a future departure.
      const { data: trips, error: tErr } = await sb
        .from("trips")
        .select("id, depart_at, seats_taken, capacity")
        .eq("vehicle_id", id)
        .gt("depart_at", new Date().toISOString())
        .neq("status", "cancelled");
      if (tErr) throw new Error(tErr.message);
      const tooFull = (trips ?? []).find((t: any) => (t.seats_taken ?? 0) > clean.capacity);
      if (tooFull)
        throw new Error(
          `A departure using this vehicle already has ${tooFull.seats_taken} seats sold. Move those passengers first.`,
        );
      const { error } = await sb.from("vehicles").update(clean).eq("id", id);
      if (error) throw new Error(friendly(error.message));
      // Future departures follow the vehicle's seat count.
      const ids = (trips ?? []).map((t: any) => t.id);
      if (ids.length) {
        const { error: uErr } = await sb
          .from("trips")
          .update({ capacity: clean.capacity })
          .in("id", ids);
        if (uErr) throw new Error(uErr.message);
      }
      return { ok: true, departuresUpdated: ids.length };
    }
    const { error } = await sb.from("vehicles").insert(clean);
    if (error) throw new Error(friendly(error.message));
    return { ok: true, departuresUpdated: 0 };
  });

export const adminDeleteVehicleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { count, error: cErr } = await sb
      .from("trips")
      .select("id", { count: "exact", head: true })
      .eq("vehicle_id", data.id);
    if (cErr) throw new Error(cErr.message);
    if (count)
      throw new Error(
        `This vehicle is on ${count} departure${count === 1 ? "" : "s"}. Mark it off road instead.`,
      );
    const { error } = await sb.from("vehicles").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const driverInput = z.object({
  id: z.string().uuid().optional(),
  full_name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .refine((v) => toIntlPhone(v) !== null, "Enter a valid Nigerian phone number"),
  license_no: z.string().trim().max(40).nullable().optional(),
  park_id: z.string().uuid().nullable().optional(),
  default_vehicle_id: z.string().uuid().nullable().optional(),
  active: z.boolean(),
  /** Email of an existing Jos Express account to link, "" to unlink, omitted to keep. */
  login_email: z.string().trim().email().or(z.literal("")).optional(),
});

export const adminUpsertDriverFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => driverInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const row: Record<string, unknown> = {
      full_name: data.full_name,
      phone: toIntlPhone(data.phone),
      license_no: data.license_no || null,
      park_id: data.park_id || null,
      default_vehicle_id: data.default_vehicle_id || null,
      active: data.active,
    };
    let userId: string | null | undefined;
    if (data.login_email !== undefined) {
      if (data.login_email === "") userId = null;
      else {
        const { data: prof, error: pErr } = await sb
          .from("profiles")
          .select("id")
          .ilike("email", data.login_email)
          .maybeSingle();
        if (pErr) throw new Error(pErr.message);
        if (!prof)
          throw new Error(
            "No Jos Express account uses that email. Ask the driver to sign up first, then link it.",
          );
        userId = prof.id;
      }
      row.user_id = userId;
    }
    let id = data.id;
    if (id) {
      const { error } = await sb.from("drivers").update(row).eq("id", id);
      if (error) throw new Error(friendly(error.message));
    } else {
      const { data: ins, error } = await sb.from("drivers").insert(row).select("id").single();
      if (error) throw new Error(friendly(error.message));
      id = ins.id as string;
    }
    if (userId) {
      // Give the account the driver role so it sees the driver screens.
      const { error: rErr } = await sb
        .from("user_roles")
        .upsert({ user_id: userId, role: "driver" }, { onConflict: "user_id,role" });
      if (rErr) throw new Error(rErr.message);
    }
    if (userId !== undefined) {
      // Keep the driver's future departures pointed at the right login.
      const { error: tErr } = await sb
        .from("trips")
        .update({ driver_user_id: userId })
        .eq("driver_id", id)
        .gt("depart_at", new Date().toISOString());
      if (tErr) throw new Error(tErr.message);
    }
    return { ok: true };
  });

export const adminDeleteDriverFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { count, error: cErr } = await sb
      .from("trips")
      .select("id", { count: "exact", head: true })
      .eq("driver_id", data.id);
    if (cErr) throw new Error(cErr.message);
    if (count)
      throw new Error(
        `This driver is on ${count} departure${count === 1 ? "" : "s"}. Mark them inactive instead.`,
      );
    const { error } = await sb.from("drivers").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
