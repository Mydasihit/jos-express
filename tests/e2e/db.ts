// Test-only data helpers. Talk to the LOCAL Supabase with the service role.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { localSupabaseEnv } from "./local-env";
import { PILOT, addDays, lagosToday } from "../../src/lib/pilot.config";

// Retry requests that never reached the server (dropped or slow connections).
async function retryingFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let last: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await fetch(input, init);
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw last;
}

let client: SupabaseClient | undefined;
export function db(): SupabaseClient {
  if (!client) {
    const env = localSupabaseEnv();
    client = createClient(env.url, env.serviceKey, {
      auth: { persistSession: false },
      global: { fetch: retryingFetch },
    });
  }
  return client;
}

async function routeId(origin: string, destination: string) {
  const { data, error } = await db()
    .from("routes")
    .select("id")
    .eq("origin", origin)
    .eq("destination", destination)
    .single();
  if (error) throw new Error(`Route ${origin}→${destination} missing. Run bun run db:seed.`);
  return data.id as string;
}

async function parkId() {
  const { data, error } = await db()
    .from("parks")
    .select("id")
    .eq("name", "Ngo Talatu Jang Park")
    .single();
  if (error) throw new Error("Pilot park missing. Run bun run db:seed.");
  return data.id as string;
}

let dayOffset = 20;
/** A Lagos date far enough out that it never collides with seeded or other test trips. */
export function freshDate() {
  dayOffset += 1;
  // 400+ days out: never near real departures, since tests may run against
  // the live database.
  return addDays(lagosToday(), 400 + dayOffset + Math.floor(Math.random() * 300));
}

export type TripOpts = {
  date?: string;
  time?: string;
  from?: string;
  to?: string;
  guaranteed?: boolean;
  /** Override the 8pm cut-off, e.g. a time in the past to test "Booking closed". */
  cutoffAt?: string;
  dropoff?: string | null;
};

export async function createTrip(opts: TripOpts = {}) {
  const date = opts.date ?? freshDate();
  const depart = new Date(`${date}T${opts.time ?? "09:00"}:00+01:00`).toISOString();
  const row: Record<string, unknown> = {
    route_id: await routeId(opts.from ?? "Jos", opts.to ?? "Abuja"),
    park_id: await parkId(),
    depart_at: depart,
    arrive_at: new Date(new Date(depart).getTime() + 4 * 3_600_000).toISOString(),
    fare: PILOT.fare,
    booking_fee: 0,
    capacity: PILOT.capacity,
    guaranteed: opts.guaranteed ?? true,
    dropoff_point: opts.dropoff === undefined ? PILOT.abujaDropoff : opts.dropoff,
    status: "scheduled",
  };
  if (opts.cutoffAt) row.booking_cutoff_at = opts.cutoffAt;
  const { data, error } = await db().from("trips").insert(row).select("*").single();
  if (error) throw error;
  return { ...data, date } as { id: string; date: string; depart_at: string } & Record<
    string,
    unknown
  >;
}

/** Book through the same RPC the app uses. */
export async function bookViaRpc(
  tripId: string,
  seats: number[],
  phone = "2348031234567",
  name = "Test Passenger",
) {
  const { data, error } = await db().rpc("pilot_create_booking", {
    _trip_id: tripId,
    _seats: seats,
    _passengers: seats.map(() => ({ name, phone })),
    _contact_name: name,
    _contact_phone: phone,
    _source: "e2e",
    _hold_minutes: PILOT.holdMinutes,
  });
  if (error) throw error;
  return data[0] as { o_booking_id: string; o_reference: string; o_total: number };
}

export async function getBooking(reference: string) {
  const { data, error } = await db()
    .from("bookings")
    .select("*")
    .eq("reference", reference)
    .single();
  if (error) throw error;
  return data as Record<string, any>;
}

export async function getTrip(id: string) {
  const { data, error } = await db().from("trips").select("*").eq("id", id).single();
  if (error) throw error;
  return data as Record<string, any>;
}

/** Remove everything a test created. */
export async function deleteTrip(id: string) {
  await db().from("bookings").delete().eq("trip_id", id);
  await db().from("trips").delete().eq("id", id);
}
