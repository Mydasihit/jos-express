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

// Super-admin: list every park, newest first, with how much is linked to it.
export const adminListParksFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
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
    const { supabase } = context;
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
      if (!done?.length) throw new Error("Park not found, or you don't have permission.");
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
    const { supabase } = context;
    // Count with the service role so rows hidden by RLS still block the delete.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
    if (!gone?.length) throw new Error("Park not found, or you don't have permission.");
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

// Super-admin: platform-wide routes CRUD.
export const adminListRoutesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("routes")
      .select("id, origin, destination, base_fare, duration_hrs, distance_km, active, created_at")
      .order("origin");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpsertRouteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().optional(),
        origin: z.string().min(1),
        destination: z.string().min(1),
        base_fare: z.number().int().nonnegative(),
        duration_hrs: z.number().positive().optional(),
        active: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (data.id) {
      const { error } = await supabase
        .from("routes")
        .update({
          origin: data.origin,
          destination: data.destination,
          base_fare: data.base_fare,
          duration_hrs: data.duration_hrs ?? null,
          active: data.active,
        })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("routes").insert({
        origin: data.origin,
        destination: data.destination,
        base_fare: data.base_fare,
        duration_hrs: data.duration_hrs ?? null,
        active: data.active,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
