import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ManifestTripOption = {
  id: string;
  depart_at: string;
  from: string;
  to: string;
  park_name: string | null;
  capacity: number;
  seats_taken: number;
  status: string;
};

export const listManifestTripsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ date: z.string() }).parse(input))
  .handler(async ({ data, context }): Promise<ManifestTripOption[]> => {
    const { supabase } = context;
    const start = new Date(`${data.date}T00:00:00Z`).toISOString();
    const end = new Date(`${data.date}T23:59:59Z`).toISOString();
    const { data: rows, error } = await supabase
      .from("trips")
      .select(
        "id,depart_at,capacity,seats_taken,status,routes!inner(origin,destination),parks(name)",
      )
      .gte("depart_at", start)
      .lte("depart_at", end)
      .order("depart_at", { ascending: true });
    if (error) throw new Error(error.message);
    return ((rows ?? []) as any[]).map((r) => ({
      id: r.id,
      depart_at: r.depart_at,
      from: r.routes.origin,
      to: r.routes.destination,
      park_name: r.parks?.name ?? null,
      capacity: r.capacity,
      seats_taken: r.seats_taken,
      status: r.status,
    }));
  });

export type ManifestPassenger = {
  booking_id: string;
  reference: string;
  seat_no: number;
  full_name: string;
  phone: string | null;
  checked_in: boolean;
  status: string;
  channel: string;
};

export type ManifestDetail = {
  trip: {
    id: string;
    depart_at: string;
    arrive_at: string | null;
    from: string;
    to: string;
    park_name: string | null;
    park_address: string | null;
    capacity: number;
    seats_taken: number;
    fare: number;
    status: string;
    vehicle_plate: string | null;
    vehicle_type: string | null;
  };
  passengers: ManifestPassenger[];
};

export const getManifestFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tripId: z.string() }).parse(input))
  .handler(async ({ data, context }): Promise<ManifestDetail | null> => {
    const { supabase } = context;
    const { data: tripRow, error: tErr } = await supabase
      .from("trips")
      .select(
        "id,depart_at,arrive_at,capacity,seats_taken,fare,status,routes!inner(origin,destination),parks(name,address),vehicles(plate,type)",
      )
      .eq("id", data.tripId)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    if (!tripRow) return null;
    const t: any = tripRow;

    const { data: bookings, error: bErr } = await supabase
      .from("bookings")
      .select("id,reference,status,channel,booking_passengers(full_name,phone,seat_no,checked_in)")
      .eq("trip_id", data.tripId)
      .neq("status", "cancelled");
    if (bErr) throw new Error(bErr.message);

    const passengers: ManifestPassenger[] = [];
    for (const b of (bookings ?? []) as any[]) {
      for (const p of (b.booking_passengers ?? []) as any[]) {
        passengers.push({
          booking_id: b.id,
          reference: b.reference,
          seat_no: p.seat_no,
          full_name: p.full_name,
          phone: p.phone,
          checked_in: p.checked_in,
          status: b.status,
          channel: b.channel,
        });
      }
    }
    passengers.sort((a, b) => a.seat_no - b.seat_no);

    return {
      trip: {
        id: t.id,
        depart_at: t.depart_at,
        arrive_at: t.arrive_at,
        from: t.routes.origin,
        to: t.routes.destination,
        park_name: t.parks?.name ?? null,
        park_address: t.parks?.address ?? null,
        capacity: t.capacity,
        seats_taken: t.seats_taken,
        fare: t.fare,
        status: t.status,
        vehicle_plate: t.vehicles?.plate ?? null,
        vehicle_type: t.vehicles?.type ?? null,
      },
      passengers,
    };
  });

export const setPassengerCheckedInFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        bookingId: z.string(),
        seatNo: z.number().int().positive(),
        checkedIn: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("booking_passengers")
      .update({ checked_in: data.checkedIn })
      .eq("booking_id", data.bookingId)
      .eq("seat_no", data.seatNo);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
