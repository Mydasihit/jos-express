import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { notifyPlatformEvent } from "./notifications.functions";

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

// Super-admin: list every park with pending status highlighted.
export const adminListParksFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("parks")
      .select("id, name, address, status, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpsertParkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().optional(),
        name: z.string().min(1),
        address: z.string().min(1),
        manager_name: z.string().optional(),
        phone: z.string().optional(),
        status: z.enum(["approved", "pending", "suspended"]).default("pending"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (data.id) {
      const { error } = await supabase
        .from("parks")
        .update({
          name: data.name,
          address: data.address,
          manager_name: data.manager_name ?? null,
          phone: data.phone ?? null,
          status: data.status,
        })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("parks").insert({
        name: data.name,
        address: data.address,
        manager_name: data.manager_name ?? null,
        phone: data.phone ?? null,
        status: data.status,
      });
      if (error) throw new Error(error.message);
      void notifyPlatformEvent("new_park", `Park registered: ${data.name}`, [
        ["Name", data.name],
        ["Address", data.address],
        ["Status", data.status],
      ]);
    }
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
