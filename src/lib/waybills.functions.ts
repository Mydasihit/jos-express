import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { notifyWaybillCreated, notifyWaybillStatusChanged } from "./notifications.functions";

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "WAY-";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

const createInput = z.object({
  sender: z.object({
    name: z.string().min(1),
    phone: z.string().min(1),
    address: z.string().optional(),
  }),
  receiver: z.object({
    name: z.string().min(1),
    phone: z.string().min(1),
    address: z.string().optional(),
  }),
  description: z.string().optional(),
  weightKg: z.number().positive(),
  fee: z.number().nonnegative(),
  fromCity: z.string(),
  toCity: z.string(),
  tripId: z.string().optional().nullable(),
});

export const createWaybillFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const code = makeCode();
    const { data: row, error } = await supabase
      .from("waybills")
      .insert({
        code,
        sender_user_id: userId,
        sender_name: data.sender.name,
        sender_phone: data.sender.phone,
        sender_address: data.sender.address ?? null,
        receiver_name: data.receiver.name,
        receiver_phone: data.receiver.phone,
        receiver_address: data.receiver.address ?? null,
        description: data.description ?? null,
        weight_kg: data.weightKg,
        fee: Math.round(data.fee),
        from_city: data.fromCity,
        to_city: data.toCity,
        trip_id: data.tripId ?? null,
        status: "registered",
      })
      .select("id, code")
      .single();
    if (error) throw new Error(error.message);
    void notifyWaybillCreated(row.id as string);
    return { id: row.id as string, code: row.code as string };
  });

export const listMyWaybillsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("waybills")
      .select("id, code, receiver_name, from_city, to_city, weight_kg, fee, status, created_at")
      .eq("sender_user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listDriverWaybillsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("waybills")
      .select(
        "id, code, sender_name, receiver_name, from_city, to_city, weight_kg, fee, status, created_at",
      )
      .eq("driver_user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listStaffWaybillsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("waybills")
      .select(
        "id, code, sender_name, receiver_name, from_city, to_city, weight_kg, fee, status, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getWaybillFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: w, error } = await supabase
      .from("waybills")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!w) return null;
    const { data: events } = await supabase
      .from("waybill_events")
      .select("status, note, at")
      .eq("waybill_id", data.id)
      .order("at", { ascending: true });
    return { ...w, events: events ?? [] } as any;
  });

export const updateWaybillStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string(),
        status: z.enum(["registered", "picked_up", "in_transit", "delivered"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("waybills")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    void notifyWaybillStatusChanged(data.id, data.status);
    return { ok: true };
  });

// Public route-status peek used by the home marketing card. Read-only, uses
// the public catalog table via anon SELECT policy.
export const listActiveRoutesFn = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data, error } = await sb
    .from("routes")
    .select("id, origin, destination, base_fare, active")
    .eq("active", true)
    .order("origin");
  if (error) throw new Error(error.message);
  return data ?? [];
});
