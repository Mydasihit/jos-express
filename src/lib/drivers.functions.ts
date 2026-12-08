import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { notifyTripStatusChanged } from "./notifications.functions";

export const listDriverTripsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("trips")
      .select(
        "id, depart_at, arrive_at, fare, capacity, seats_taken, status, routes(origin, destination)",
      )
      .eq("driver_user_id", userId)
      .order("depart_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id,
      depart_at: r.depart_at,
      arrive_at: r.arrive_at,
      fare: r.fare,
      capacity: r.capacity,
      seats_taken: r.seats_taken,
      status: r.status,
      from: r.routes?.origin ?? "",
      to: r.routes?.destination ?? "",
    }));
  });

export const setTripStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        tripId: z.string(),
        status: z.enum(["scheduled", "boarding", "departed", "completed", "cancelled"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("trips")
      .update({ status: data.status })
      .eq("id", data.tripId);
    if (error) throw new Error(error.message);
    void notifyTripStatusChanged(data.tripId, data.status);
    return { ok: true };
  });

export const listDriverEarningsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    // Trips assigned to me + total booked revenue per trip.
    const { data: trips, error } = await supabase
      .from("trips")
      .select(
        "id, depart_at, fare, booking_fee, capacity, seats_taken, status, routes(origin, destination)",
      )
      .eq("driver_user_id", userId)
      .order("depart_at", { ascending: false })
      .limit(30);
    if (error) throw new Error(error.message);
    const rows = (trips ?? []).map((t: any) => {
      const grossPerSeat = t.fare ?? 0; // includes booking fee
      const tripFarePerSeat = grossPerSeat - (t.booking_fee ?? 0);
      return {
        id: t.id,
        depart_at: t.depart_at,
        from: t.routes?.origin ?? "",
        to: t.routes?.destination ?? "",
        seats_taken: t.seats_taken,
        capacity: t.capacity,
        status: t.status,
        // Driver share = trip fare (excluding platform fee) × seats sold
        driver_share: tripFarePerSeat * (t.seats_taken ?? 0),
        platform_fee: (t.booking_fee ?? 0) * (t.seats_taken ?? 0),
      };
    });
    const total_driver_share = rows.reduce((s, r) => s + r.driver_share, 0);
    const completed_trips = rows.filter((r) => r.status === "completed").length;
    return { rows, total_driver_share, completed_trips };
  });

export const listDriverPassengersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tripId: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("bookings")
      .select(
        "id, reference, seats, status, channel, booking_passengers(full_name, phone, seat_no, checked_in)",
      )
      .eq("trip_id", data.tripId)
      .neq("status", "cancelled");
    if (error) throw new Error(error.message);
    const out: Array<{
      reference: string;
      seat_no: number;
      name: string;
      phone: string | null;
      checked_in: boolean;
      status: string;
    }> = [];
    for (const b of (rows ?? []) as any[]) {
      for (const p of (b.booking_passengers ?? []) as any[]) {
        out.push({
          reference: b.reference,
          seat_no: p.seat_no,
          name: p.full_name,
          phone: p.phone,
          checked_in: p.checked_in,
          status: b.status,
        });
      }
    }
    out.sort((a, b) => a.seat_no - b.seat_no);
    return out;
  });

// Park-admin view of drivers in their park.
export const parkListDriversFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("drivers")
      .select(
        "id, user_id, license_no, rating, trips_count, verification, park_id, parks(name), profiles!drivers_user_id_fkey(full_name, phone)",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((d: any) => ({
      id: d.id,
      user_id: d.user_id,
      full_name: d.profiles?.full_name ?? "",
      phone: d.profiles?.phone ?? "",
      license_no: d.license_no,
      rating: d.rating,
      trips_count: d.trips_count,
      verification: d.verification,
      park_name: d.parks?.name ?? "",
    }));
  });

export const parkListVehiclesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("vehicles")
      .select("id, plate, type, capacity, status, park_id, driver_user_id, parks(name)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const parkListStaffFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("park_staff")
      .select(
        "id, user_id, park_id, staff_role, status, created_at, parks(name), profiles!park_staff_user_id_fkey(full_name, phone)",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((s: any) => ({
      id: s.id,
      user_id: s.user_id,
      full_name: s.profiles?.full_name ?? "",
      phone: s.profiles?.phone ?? "",
      staff_role: s.staff_role,
      status: s.status,
      park_name: s.parks?.name ?? "",
    }));
  });

export const parkListDeparturesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("trips")
      .select(
        "id, depart_at, capacity, seats_taken, status, routes(origin, destination), parks(name), vehicles(plate)",
      )
      .gte("depart_at", new Date(Date.now() - 6 * 3600 * 1000).toISOString())
      .order("depart_at", { ascending: true })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id,
      depart_at: r.depart_at,
      from: r.routes?.origin ?? "",
      to: r.routes?.destination ?? "",
      park_name: r.parks?.name ?? "",
      vehicle_plate: r.vehicles?.plate ?? "",
      capacity: r.capacity,
      seats_taken: r.seats_taken,
      status: r.status,
    }));
  });

export const parkRevenueFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("bookings")
      .select("total, status, created_at, trips!inner(park_id, parks(name))");
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as any[];
    const total = rows
      .filter((r) => r.status !== "cancelled" && r.status !== "refunded")
      .reduce((s, r) => s + (r.total ?? 0), 0);
    const bookings = rows.length;
    return { total, bookings };
  });

export const adminListDriversFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("drivers")
      .select(
        "id, user_id, license_no, rating, trips_count, verification, park_id, parks(name), profiles!drivers_user_id_fkey(full_name, phone)",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((d: any) => ({
      id: d.id,
      full_name: d.profiles?.full_name ?? "",
      phone: d.profiles?.phone ?? "",
      license_no: d.license_no,
      rating: d.rating,
      trips_count: d.trips_count,
      verification: d.verification,
      park_name: d.parks?.name ?? "",
    }));
  });

export const adminRevenueFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("bookings")
      .select("total, status, created_at, seats, trips(booking_fee)");
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as any[];
    const active = rows.filter((r) => r.status !== "cancelled" && r.status !== "refunded");
    const gross = active.reduce((s, r) => s + (r.total ?? 0), 0);
    const platform = active.reduce((s, r) => {
      const seats = (r.seats ?? []).length;
      return s + seats * (r.trips?.booking_fee ?? 0);
    }, 0);
    return { gross, platform, bookings: rows.length };
  });
