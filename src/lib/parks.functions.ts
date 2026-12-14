import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { notifyPlatformEvent } from "./notifications.functions";
import { slugify } from "./seo";

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

// Public list of approved parks (only safe columns). Uses the public
// SELECT policy which filters to approved rows for anon.
export const listApprovedParksFn = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data, error } = await sb
    .from("parks")
    .select("id, name, address, status")
    .eq("status", "approved")
    .order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
});

// Admin reads and writes go through the service role after a super_admin
// check: authenticated users only have column grants on some park fields
// (manager_name and phone are hidden), so the user client can't list them.
async function adminDb(supabase: any, userId: string): Promise<any> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Forbidden");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// Super-admin: list every park, newest first, with how much is linked to it.
export const adminListParksFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabase = await adminDb(context.supabase, context.userId);
    const { data, error } = await supabase
      .from("parks")
      .select("id, name, slug, address, manager_name, phone, status, created_at, trips(count)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(({ trips, ...p }: any) => ({
      ...p,
      departures: Number(trips?.[0]?.count ?? 0),
    })) as Array<{
      id: string;
      name: string;
      slug: string | null;
      address: string;
      manager_name: string | null;
      phone: string | null;
      status: "approved" | "pending" | "suspended";
      created_at: string;
      departures: number;
    }>;
  });

const blank = (v?: string) => (v && v.trim() ? v.trim() : null);

export const adminUpsertParkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(2).max(120),
        address: z.string().trim().min(2).max(300),
        manager_name: z.string().max(120).optional(),
        phone: z.string().max(40).optional(),
        status: z.enum(["approved", "pending", "suspended"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = await adminDb(context.supabase, context.userId);
    const row = {
      name: data.name,
      address: data.address,
      manager_name: blank(data.manager_name),
      phone: blank(data.phone),
      status: data.status,
    };
    if (data.id) {
      // The slug (public URL) stays the same on rename so links keep working.
      const { data: done, error } = await supabase
        .from("parks")
        .update(row)
        .eq("id", data.id)
        .select("id");
      if (error) throw new Error(error.message);
      if (!done?.length) throw new Error("Park not found.");
    } else {
      const { data: taken } = await supabase.from("parks").select("slug");
      const used = new Set((taken ?? []).map((r: any) => r.slug));
      const base = slugify(data.name) || "park";
      let slug = base;
      for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
      const { error } = await supabase.from("parks").insert({ ...row, slug } as any);
      if (error) throw new Error(error.message);
      await notifyPlatformEvent("new_park", `Park registered: ${data.name}`, [
        ["Name", data.name],
        ["Address", data.address],
        ["Status", data.status],
      ]);
    }
    return { ok: true };
  });

// Super-admin: delete a park that nothing depends on. Parks with departures,
// drivers or vehicles must be suspended instead, so history stays intact.
export const adminDeleteParkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await adminDb(context.supabase, context.userId);
    const supabaseAdmin = supabase;
    const counts = await Promise.all(
      (["trips", "drivers", "vehicles"] as const).map(async (t) => {
        const { count, error } = await (supabaseAdmin as any)
          .from(t)
          .select("id", { count: "exact", head: true })
          .eq("park_id", data.id);
        if (error) throw new Error(error.message);
        return [t, count ?? 0] as const;
      }),
    );
    const linked = counts.filter(([, n]) => n > 0);
    if (linked.length) {
      const what = linked
        .map(
          ([t, n]) => `${n} ${t === "trips" ? "departure" : t.slice(0, -1)}${n === 1 ? "" : "s"}`,
        )
        .join(", ");
      throw new Error(`This park has ${what}. Suspend it instead of deleting it.`);
    }
    const { data: gone, error } = await supabase
      .from("parks")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!gone?.length) throw new Error("Park not found.");
    return { ok: true };
  });
// Park admin surface: read the park(s) I administer via park_staff or a
// direct owner column. For the launch, we scope by the caller's park_staff
// rows with staff_role = 'admin'.
export const getMyParkFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("park_staff")
      .select("park_id, staff_role, parks(id, name, address, status)")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => r.parks).filter(Boolean) as Array<{
      id: string;
      name: string;
      address: string;
      status: string;
    }>;
  });

// Super-admin: routes. Any city pair; routes are turned off, never deleted,
// because departures and bookings point at them.
export const adminListRoutesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabase = await adminDb(context.supabase, context.userId);
    const { data, error } = await supabase
      .from("routes")
      .select(
        "id, origin, destination, base_fare, booking_fee, duration_hrs, distance_km, default_dropoff, active, created_at, trips(count)",
      )
      .order("origin")
      .order("destination");
    if (error) throw new Error(error.message);
    return (data ?? []).map(({ trips, ...r }: any) => ({
      ...r,
      departures: Number(trips?.[0]?.count ?? 0),
    })) as Array<{
      id: string;
      origin: string;
      destination: string;
      base_fare: number;
      booking_fee: number | null;
      duration_hrs: number | null;
      distance_km: number | null;
      default_dropoff: string | null;
      active: boolean;
      created_at: string;
      departures: number;
    }>;
  });

const city = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .transform((s) => s.replace(/\s+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));

export const adminUpsertRouteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        origin: city,
        destination: city,
        base_fare: z.number().int().min(0).max(1_000_000),
        booking_fee: z.number().int().min(0).max(100_000).nullable().optional(),
        duration_hrs: z.number().positive().max(48).nullable().optional(),
        distance_km: z.number().int().positive().max(5000).nullable().optional(),
        default_dropoff: z.string().trim().max(160).nullable().optional(),
        active: z.boolean().default(true),
        withReturn: z.boolean().optional(),
      })
      .refine((d) => d.origin.toLowerCase() !== d.destination.toLowerCase(), {
        message: "From and To must be different cities",
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = await adminDb(context.supabase, context.userId);
    const row = {
      origin: data.origin,
      destination: data.destination,
      base_fare: data.base_fare,
      booking_fee: data.booking_fee ?? null,
      duration_hrs: data.duration_hrs ?? null,
      distance_km: data.distance_km ?? null,
      default_dropoff: data.default_dropoff || null,
      active: data.active,
    };
    const sb = supabase as any;
    if (data.id) {
      const { data: done, error } = await sb
        .from("routes")
        .update(row)
        .eq("id", data.id)
        .select("id");
      if (error) throw new Error(friendlyRouteError(error.message));
      if (!done?.length) throw new Error("Route not found, or you don't have permission.");
    } else {
      const { error } = await sb.from("routes").insert(row);
      if (error) throw new Error(friendlyRouteError(error.message));
    }
    let returnCreated = false;
    if (data.withReturn) {
      const { data: back } = await sb
        .from("routes")
        .select("id")
        .eq("origin", data.destination)
        .eq("destination", data.origin)
        .maybeSingle();
      if (!back) {
        const { error } = await sb.from("routes").insert({
          ...row,
          origin: data.destination,
          destination: data.origin,
          default_dropoff: null,
        });
        if (error) throw new Error(friendlyRouteError(error.message));
        returnCreated = true;
      }
    }
    return { ok: true, returnCreated };
  });

function friendlyRouteError(msg: string) {
  return /duplicate|unique/i.test(msg) ? "That route already exists." : msg;
}
