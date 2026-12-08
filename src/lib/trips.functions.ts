import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

const searchInput = z.object({
  from: z.string(),
  to: z.string(),
  date: z.string(), // YYYY-MM-DD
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
};

export const searchTripsFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => searchInput.parse(input))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const dayStart = new Date(`${data.date}T00:00:00Z`).toISOString();
    const dayEnd = new Date(`${data.date}T23:59:59Z`).toISOString();
    const { data: rows, error } = await sb
      .from("trips")
      .select("id,depart_at,arrive_at,fare,booking_fee,capacity,seats_taken,status,routes!inner(origin,destination),parks(name)")
      .gte("depart_at", dayStart)
      .lte("depart_at", dayEnd)
      .in("status", ["scheduled", "boarding"])
      .eq("routes.origin", data.from)
      .eq("routes.destination", data.to)
      .order("depart_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: any) => ({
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
    })) as SearchedTrip[];
  });

export const getTripFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: row, error } = await sb
      .from("trips")
      .select("id,depart_at,arrive_at,fare,booking_fee,capacity,seats_taken,status,routes!inner(origin,destination),parks(name,address)")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    // taken seats: aggregate from active bookings via a separate query
    const { data: bookings } = await sb
      .from("bookings")
      .select("seats,status")
      .eq("trip_id", data.id)
      .neq("status", "cancelled");
    const taken: number[] = [];
    for (const b of bookings ?? []) for (const s of (b.seats ?? []) as number[]) if (!taken.includes(s)) taken.push(s);
    const r: any = row;
    return {
      id: r.id,
      from: r.routes.origin,
      to: r.routes.destination,
      depart_at: r.depart_at as string,
      arrive_at: r.arrive_at as string | null,
      fare: r.fare as number,
      booking_fee: r.booking_fee as number,
      capacity: r.capacity as number,
      seats_taken: r.seats_taken as number,
      status: r.status as string,
      park_name: r.parks?.name ?? null,
      park_address: r.parks?.address ?? null,
      taken_seats: taken,
    };
  });