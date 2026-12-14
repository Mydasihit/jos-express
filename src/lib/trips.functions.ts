import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { RULES, lagosDayBounds, type SeatLayout } from "./pilot.config";

// Public trip reads go through the service-role client on the server so
// anonymous visitors see accurate seat availability (bookings are not
// readable by anon under RLS). Only safe, public fields are returned.
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function releaseExpiredHolds() {
  try {
    const sb = await admin();
    await sb.rpc("pilot_expire_reservations", { _hold_minutes: RULES.holdMinutes });
  } catch (e) {
    console.error("[trips] expire holds failed", e);
  }
}

const searchInput = z.object({
  from: z.string().max(40),
  to: z.string().max(40),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type SearchedTrip = {
  id: string;
  from: string;
  to: string;
  depart_at: string;
  arrive_at: string | null;
  fare: number;
  booking_fee: number;
  capacity: number;
  seats_taken: number;
  park_name: string | null;
  guaranteed: boolean;
  dropoff_point: string | null;
  vehicle_type: string | null;
  booking_cutoff_at: string | null;
  closed: boolean;
};

export const searchTripsFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => searchInput.parse(input))
  .handler(async ({ data }) => {
    await releaseExpiredHolds();
    const sb = await admin();
    const { start, end } = lagosDayBounds(data.date);
    const { data: rows, error } = await sb
      .from("trips")
      .select(
        "id,depart_at,arrive_at,fare,booking_fee,capacity,seats_taken,status,guaranteed,dropoff_point,booking_cutoff_at,routes!inner(origin,destination,default_dropoff),parks(name),vehicles(type)",
      )
      .gte("depart_at", start)
      .lte("depart_at", end)
      .in("status", ["scheduled", "boarding"])
      .eq("routes.origin", data.from)
      .eq("routes.destination", data.to)
      .order("depart_at", { ascending: true });
    if (error) {
      console.error("[search] query failed", error);
      throw new Error(error.message);
    }
    const now = Date.now();
    return (rows ?? []).map((r: any) => {
      const cutoff = r.booking_cutoff_at ?? r.depart_at;
      return {
        id: r.id,
        from: r.routes.origin,
        to: r.routes.destination,
        depart_at: r.depart_at,
        arrive_at: r.arrive_at,
        fare: r.fare,
        booking_fee: r.booking_fee,
        capacity: r.capacity,
        seats_taken: r.seats_taken,
        park_name: r.parks?.name ?? null,
        guaranteed: !!r.guaranteed,
        dropoff_point: r.dropoff_point ?? r.routes?.default_dropoff ?? null,
        vehicle_type: (r.vehicles?.type ?? null) as string | null,
        booking_cutoff_at: r.booking_cutoff_at ?? null,
        closed: new Date(cutoff).getTime() < now,
      };
    }) as SearchedTrip[];
  });

export const getTripFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await releaseExpiredHolds();
    const sb = await admin();
    const { data: row, error } = await sb
      .from("trips")
      .select(
        "id,depart_at,arrive_at,fare,booking_fee,capacity,seats_taken,status,guaranteed,dropoff_point,booking_cutoff_at,routes!inner(origin,destination,default_dropoff),parks(name,address),vehicles(type,front_seats,seats_per_row)",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    const { data: bookings } = await sb
      .from("bookings")
      .select("seats,status")
      .eq("trip_id", data.id)
      .not("status", "in", "(cancelled,refunded)");
    const taken: number[] = [];
    for (const b of bookings ?? [])
      for (const s of (b.seats ?? []) as number[]) if (!taken.includes(s)) taken.push(s);
    const r: any = row;
    const cutoff = r.booking_cutoff_at ?? r.depart_at;
    return {
      id: r.id as string,
      from: r.routes.origin as string,
      to: r.routes.destination as string,
      depart_at: r.depart_at as string,
      arrive_at: r.arrive_at as string | null,
      fare: r.fare as number,
      booking_fee: r.booking_fee as number,
      capacity: r.capacity as number,
      seats_taken: r.seats_taken as number,
      status: r.status as string,
      park_name: (r.parks?.name ?? null) as string | null,
      park_address: (r.parks?.address ?? null) as string | null,
      guaranteed: !!r.guaranteed,
      dropoff_point: (r.dropoff_point ?? r.routes.default_dropoff ?? null) as string | null,
      booking_cutoff_at: (r.booking_cutoff_at ?? null) as string | null,
      vehicle_type: (r.vehicles?.type ?? null) as string | null,
      layout: (r.vehicles
        ? { front: r.vehicles.front_seats, perRow: r.vehicles.seats_per_row }
        : null) as SeatLayout | null,
      closed:
        new Date(cutoff).getTime() < Date.now() || !["scheduled", "boarding"].includes(r.status),
      taken_seats: taken,
    };
  });
