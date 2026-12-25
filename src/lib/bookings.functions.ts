import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  notifyAdminBooking,
  notifyBookingReserved,
  notifyBookingCheckedIn,
} from "./notifications.functions";
import { toIntlPhone } from "./pilot.config";

function makeRef() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "JOS-";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

const createInput = z.object({
  tripId: z.string(),
  seats: z.array(z.number().int().positive()).min(1),
  passengers: z.array(z.object({ name: z.string().min(1), phone: z.string().min(1) })).min(1),
});

export const createBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.seats.length !== data.passengers.length) {
      throw new Error("Seats and passengers count must match");
    }
    // Load trip for pricing + capacity check
    const { data: trip, error: tErr } = await supabase
      .from("trips")
      .select("id, fare, capacity, seats_taken, status")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    if (!trip) throw new Error("Trip not found");
    if (trip.status !== "scheduled" && trip.status !== "boarding") {
      throw new Error("Trip is not open for booking");
    }
    if (trip.seats_taken + data.seats.length > trip.capacity) {
      throw new Error("Not enough seats available");
    }
    const total = trip.fare * data.seats.length;
    const reference = makeRef();
    const { data: booking, error } = await supabase
      .from("bookings")
      .insert({
        reference,
        trip_id: data.tripId,
        passenger_user_id: userId,
        seats: data.seats,
        total,
        // Pay-at-park model: hold the seat as reserved. Staff confirm cash at
        // the counter which flips this to "paid" on check-in.
        status: "reserved",
        channel: "online",
      })
      .select("id, reference")
      .single();
    if (error) throw new Error(error.message);
    const passRows = data.passengers.map((p, i) => ({
      booking_id: booking.id,
      full_name: p.name,
      phone: p.phone,
      seat_no: data.seats[i],
    }));
    const { error: pErr } = await supabase.from("booking_passengers").insert(passRows);
    if (pErr) throw new Error(pErr.message);
    // Awaited: on serverless, work left running after the response can be frozen.
    await notifyBookingReserved(booking.id as string);
    await notifyAdminBooking("new", { id: booking.id as string });
    return { reference: booking.reference };
  });

// Walk-in booking sold by park staff at the counter for cash. Goes through
// pilot_walkin_booking, which locks the departure and refuses a seat that is
// already sold, so two staff (or staff + website) can't sell the same seat.
const walkinInput = z.object({
  tripId: z.string(),
  seats: z.array(z.number().int().positive()).min(1),
  passengers: z.array(z.object({ name: z.string().trim().min(1), phone: z.string() })).min(1),
  farePerSeat: z.number().int().positive().optional(),
});

const SELLER_ROLES = ["park_staff", "park_admin", "super_admin"] as const;

export const createWalkinBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => walkinInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.seats.length !== data.passengers.length) {
      throw new Error("Seats and passengers count must match");
    }
    const { data: roles, error: rErr } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .in("role", SELLER_ROLES)
      .limit(1);
    if (rErr) throw new Error(rErr.message);
    if (!roles || roles.length === 0) throw new Error("Only park staff can sell walk-in seats.");

    const passengers = data.passengers.map((p) => {
      const phone = p.phone.trim() ? toIntlPhone(p.phone) : null;
      if (p.phone.trim() && !phone) {
        throw new Error(`"${p.phone}" is not a valid Nigerian phone number.`);
      }
      return { name: p.name, phone: phone ?? "" };
    });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.rpc("pilot_walkin_booking", {
      _trip_id: data.tripId,
      _seats: data.seats,
      _passengers: passengers,
      _fare_per_seat: data.farePerSeat,
      _note: `Walk-in sold by ${userId}`,
    });
    if (error) throw new Error(error.message.replace(/^.*?ERROR:\s*/, ""));
    const row = (rows ?? [])[0];
    if (!row) throw new Error("Could not create the booking. Please try again.");
    await notifyBookingReserved(row.o_booking_id);
    await notifyAdminBooking("new", { id: row.o_booking_id });
    return { reference: row.o_reference, total: row.o_total };
  });

// Staff/driver check-in: mark the booking paid + boarded and stamp each
// passenger checked_in.
export const checkInBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ reference: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: b, error } = await supabase
      .from("bookings")
      .update({ status: "checked_in" })
      .eq("reference", data.reference)
      .select("id, reference, status")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!b) throw new Error("Booking not found");
    const { error: pErr } = await supabase
      .from("booking_passengers")
      .update({ checked_in: true })
      .eq("booking_id", b.id);
    if (pErr) throw new Error(pErr.message);
    void notifyBookingCheckedIn(b.id as string);
    return { ok: true, reference: b.reference };
  });

export const getMyBookingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "id, reference, seats, total, status, created_at, trips(depart_at, fare, routes(origin, destination))",
      )
      .eq("passenger_user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((b: any) => ({
      id: b.id as string,
      reference: b.reference as string,
      seats: (b.seats ?? []) as number[],
      total: b.total as number,
      status: b.status as string,
      created_at: b.created_at as string,
      from: b.trips?.routes?.origin ?? "",
      to: b.trips?.routes?.destination ?? "",
      depart_at: b.trips?.depart_at ?? null,
    }));
  });

export const getBookingByRefFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ reference: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: booking, error } = await supabase
      .from("bookings")
      .select(
        "id, reference, seats, total, status, created_at, trip_id, trips(depart_at, arrive_at, fare, routes(origin, destination), parks(name, address))",
      )
      .eq("reference", data.reference)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!booking) return null;
    const { data: pax } = await supabase
      .from("booking_passengers")
      .select("full_name, phone, seat_no, checked_in")
      .eq("booking_id", (booking as any).id)
      .order("seat_no");
    const b: any = booking;
    return {
      id: b.id as string,
      reference: b.reference as string,
      seats: (b.seats ?? []) as number[],
      total: b.total as number,
      status: b.status as string,
      created_at: b.created_at as string,
      from: b.trips?.routes?.origin ?? "",
      to: b.trips?.routes?.destination ?? "",
      depart_at: b.trips?.depart_at ?? null,
      arrive_at: b.trips?.arrive_at ?? null,
      park_name: b.trips?.parks?.name ?? null,
      park_address: b.trips?.parks?.address ?? null,
      passengers: (pax ?? []) as {
        full_name: string;
        phone: string | null;
        seat_no: number;
        checked_in: boolean;
      }[],
    };
  });

export const cancelBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ reference: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("reference", data.reference);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
