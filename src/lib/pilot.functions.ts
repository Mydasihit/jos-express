// Server functions for the 30-day pilot: guest checkout, public tickets,
// customer cancellation, departure scheduling and the admin pilot desk.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  notifyAdminBooking,
  notifyBookingReserved,
  notifyPlatformEvent,
  sendJourneyEmail,
} from "./notifications.functions";
import {
  RULES,
  lagosDayBounds,
  toIntlPhone,
  maskPhone,
  addDays,
  cutoffLabel,
  type SeatLayout,
} from "./pilot.config";
import type { Database } from "@/integrations/supabase/types";

type TripUpdate = Database["public"]["Tables"]["trips"]["Update"];

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error("Forbidden");
}

const ACTIVE = ["reserved", "paid", "checked_in", "boarded", "completed", "no_show"];
const PAID_LIKE = ["paid", "checked_in", "boarded", "completed", "no_show"];

// ------------------------------------------------------------------
// Guest checkout
// ------------------------------------------------------------------

const phoneSchema = z
  .string()
  .trim()
  .min(7)
  .max(20)
  .refine((v) => toIntlPhone(v) !== null, "Enter a valid Nigerian phone number");

const guestBookingInput = z.object({
  tripId: z.string().uuid(),
  seats: z.array(z.number().int().positive().max(100)).min(1).max(6),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: phoneSchema,
  contactEmail: z
    .string()
    .trim()
    .max(120)
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  passengers: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(80),
        phone: z.string().trim().max(20).optional(),
      }),
    )
    .min(1)
    .max(6),
  source: z.string().trim().max(60).optional(),
});

export const createGuestBookingFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => guestBookingInput.parse(input))
  .handler(async ({ data }) => {
    if (data.seats.length !== data.passengers.length)
      throw new Error("Each seat needs a passenger name.");
    const sb = await admin();
    const contactIntl = toIntlPhone(data.contactPhone)!;
    const { data: rows, error } = await sb.rpc("pilot_create_booking", {
      _trip_id: data.tripId,
      _seats: data.seats,
      _passengers: data.passengers.map((p) => ({
        name: p.name,
        phone: p.phone ? (toIntlPhone(p.phone) ?? p.phone) : contactIntl,
      })),
      _contact_name: data.contactName,
      _contact_phone: contactIntl,
      _source: data.source ?? "",
      _hold_minutes: RULES.holdMinutes,
    });
    if (error) {
      // Postgres RAISE messages are written for customers.
      throw new Error(error.message.replace(/^.*?ERROR:\s*/, ""));
    }
    const row = (rows ?? [])[0];
    if (!row) throw new Error("Could not create the booking. Please try again.");
    if (data.contactEmail) {
      // Saved before the "seat on hold" email so it has somewhere to go.
      const { error: eErr } = await (sb as any)
        .from("bookings")
        .update({ contact_email: data.contactEmail.toLowerCase() })
        .eq("id", row.o_booking_id);
      if (eErr) console.error("[pilot] saving contact email failed", eErr);
    }
    // Awaited: on serverless, work left running after the response can be frozen.
    await notifyBookingReserved(row.o_booking_id);
    await notifyAdminBooking("new", { id: row.o_booking_id });
    return { reference: row.o_reference as string, holdUntil: row.o_hold_until as string };
  });

// ------------------------------------------------------------------
// Public ticket
// ------------------------------------------------------------------

export type PublicBooking = {
  reference: string;
  status: string;
  total: number;
  seats: number[];
  created_at: string;
  hold_until: string | null;
  paid_at: string | null;
  cancel_reason: string | null;
  contact_name: string | null;
  contact_phone_masked: string;
  passengers: { full_name: string; seat_no: number }[];
  trip: {
    id: string;
    from: string;
    to: string;
    depart_at: string;
    status: string;
    guaranteed: boolean;
    dropoff_point: string | null;
    capacity: number | null;
    vehicle: { type: string; plate: string } | null;
    layout: SeatLayout | null;
    booking_cutoff_at: string | null;
    park_name: string | null;
    park_address: string | null;
  };
  can_cancel: boolean;
};

export const getPublicBookingFn = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({
        reference: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{2,3}-[A-Z0-9]{6}$/),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<PublicBooking | null> => {
    const sb = await admin();
    await sb.rpc("pilot_expire_reservations", { _hold_minutes: RULES.holdMinutes });
    const { data: b, error } = await sb
      .from("bookings")
      .select(
        "id,reference,status,total,seats,created_at,paid_at,cancel_reason,contact_name,contact_phone,booking_passengers(full_name,seat_no),trips(id,depart_at,status,guaranteed,dropoff_point,booking_cutoff_at,capacity,routes(origin,destination,default_dropoff),parks(name,address),vehicles(type,plate,front_seats,seats_per_row))",
      )
      .eq("reference", data.reference)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!b) return null;
    const r: any = b;
    const t = r.trips ?? {};
    const cutoff: string | null = t.booking_cutoff_at ?? t.depart_at ?? null;
    const holdUntil =
      r.status === "reserved"
        ? new Date(
            Math.min(
              new Date(r.created_at).getTime() + RULES.holdMinutes * 60_000,
              cutoff ? new Date(cutoff).getTime() : Infinity,
            ),
          ).toISOString()
        : null;
    return {
      reference: r.reference,
      status: r.status,
      total: r.total,
      seats: r.seats ?? [],
      created_at: r.created_at,
      hold_until: holdUntil,
      paid_at: r.paid_at,
      cancel_reason: r.cancel_reason,
      contact_name: r.contact_name,
      contact_phone_masked: maskPhone(r.contact_phone),
      passengers: ((r.booking_passengers ?? []) as any[])
        .map((p) => ({ full_name: p.full_name, seat_no: p.seat_no }))
        .sort((a, b) => a.seat_no - b.seat_no),
      trip: {
        id: t.id,
        from: t.routes?.origin ?? "",
        to: t.routes?.destination ?? "",
        depart_at: t.depart_at,
        status: t.status,
        guaranteed: !!t.guaranteed,
        dropoff_point: t.dropoff_point ?? t.routes?.default_dropoff ?? null,
        capacity: (t.capacity ?? null) as number | null,
        vehicle: t.vehicles
          ? { type: t.vehicles.type as string, plate: t.vehicles.plate as string }
          : null,
        layout: (t.vehicles
          ? { front: t.vehicles.front_seats, perRow: t.vehicles.seats_per_row }
          : null) as SeatLayout | null,
        booking_cutoff_at: t.booking_cutoff_at ?? null,
        park_name: t.parks?.name ?? null,
        park_address: t.parks?.address ?? null,
      },
      can_cancel:
        ["reserved", "paid"].includes(r.status) &&
        !!cutoff &&
        new Date(cutoff).getTime() > Date.now(),
    };
  });

// ------------------------------------------------------------------
// Customer cancellation (before the 8pm cut-off, phone-verified)
// ------------------------------------------------------------------

export const cancelGuestBookingFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        reference: z.string().trim().toUpperCase(),
        phoneLast4: z
          .string()
          .trim()
          .regex(/^\d{4}$/, "Enter the last 4 digits of your phone number"),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const { data: b, error } = await sb
      .from("bookings")
      .select("id,reference,status,contact_phone,total,trips(depart_at,booking_cutoff_at)")
      .eq("reference", data.reference)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const r: any = b;
    if (!r) throw new Error("Booking not found.");
    if (!r.contact_phone || !String(r.contact_phone).endsWith(data.phoneLast4)) {
      throw new Error("That phone number does not match this booking.");
    }
    if (!["reserved", "paid"].includes(r.status))
      throw new Error("This booking can no longer be cancelled.");
    const cutoff = r.trips?.booking_cutoff_at ?? r.trips?.depart_at;
    if (!cutoff || new Date(cutoff).getTime() <= Date.now()) {
      throw new Error(`Cancellations closed at ${cutoffLabel()}. A missed trip is not refundable.`);
    }
    const wasPaid = r.status === "paid";
    const { error: uErr } = await sb
      .from("bookings")
      .update({
        status: "cancelled",
        cancel_reason: "customer_cancel",
        cancelled_at: new Date().toISOString(),
        refund_due: wasPaid,
      })
      .eq("id", r.id);
    if (uErr) throw new Error(uErr.message);
    await sendJourneyEmail("cancelled", { id: r.id });
    if (wasPaid) {
      await notifyPlatformEvent("refund_due", `Refund due: ${r.reference}`, [
        ["Reference", r.reference],
        ["Amount", `₦${Number(r.total).toLocaleString("en-NG")}`],
        ["Phone", r.contact_phone],
      ]);
    }
    return { ok: true, refundDue: wasPaid };
  });

// ------------------------------------------------------------------
// Admin: routes + parks for the scheduler
// ------------------------------------------------------------------

export const adminSchedulerOptionsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const sb = (await admin()) as any;
    const [
      { data: routes, error: rErr },
      { data: parks, error: pErr },
      { data: vehicles, error: vErr },
      { data: drivers, error: dErr },
    ] = await Promise.all([
      sb
        .from("routes")
        .select("id,origin,destination,duration_hrs,base_fare,default_dropoff,active")
        .order("origin"),
      sb.from("parks").select("id,name,status").order("name"),
      sb
        .from("vehicles")
        .select("id,plate,type,capacity,status")
        .neq("status", "maintenance")
        .order("plate"),
      sb
        .from("drivers")
        .select("id,full_name,default_vehicle_id")
        .eq("active", true)
        .order("full_name"),
    ]);
    for (const e of [rErr, pErr, vErr, dErr]) if (e) throw new Error(e.message);
    return {
      routes: (routes ?? []) as any[],
      parks: (parks ?? []) as any[],
      vehicles: (vehicles ?? []) as Array<{
        id: string;
        plate: string;
        type: string;
        capacity: number;
        status: string;
      }>,
      drivers: (drivers ?? []) as Array<{
        id: string;
        full_name: string | null;
        default_vehicle_id: string | null;
      }>,
    };
  });

// Quick setup: ensures the Jos ⇄ Abuja routes and the main park exist.
export const adminEnsurePilotBasicsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        parkName: z.string().trim().min(2).max(120),
        parkAddress: z.string().trim().min(2).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const sb = await admin();
    for (const [origin, destination] of [
      ["Jos", "Abuja"],
      ["Abuja", "Jos"],
    ]) {
      const { error } = await sb.from("routes").upsert(
        {
          origin,
          destination,
          distance_km: 280,
          duration_hrs: 4,
          base_fare: RULES.fare,
          active: true,
        },
        { onConflict: "origin,destination" },
      );
      if (error) throw new Error(error.message);
    }
    const { data: existing } = await sb
      .from("parks")
      .select("id")
      .eq("name", data.parkName)
      .maybeSingle();
    if (!existing) {
      const { error } = await sb
        .from("parks")
        .insert({ name: data.parkName, address: data.parkAddress, status: "approved" });
      if (error) throw new Error(error.message);
    } else {
      await sb
        .from("parks")
        .update({ status: "approved", address: data.parkAddress })
        .eq("id", (existing as any).id);
    }
    return { ok: true };
  });

// ------------------------------------------------------------------
// Admin: schedule departures
// ------------------------------------------------------------------

const scheduleInput = z.object({
  routeId: z.string().uuid(),
  parkId: z.string().uuid().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.number().int().min(1).max(60),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  fare: z.number().int().min(500).max(500000),
  capacity: z.number().int().min(1).max(100),
  guaranteed: z.boolean(),
  dropoffPoint: z.string().trim().max(160).optional(),
  vehicleId: z.string().uuid().nullable().optional(),
  driverId: z.string().uuid().nullable().optional(),
});

export const adminScheduleDeparturesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scheduleInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const { data: route, error: rErr } = await supabase
      .from("routes")
      .select("id,duration_hrs,booking_fee,default_dropoff")
      .eq("id", data.routeId)
      .maybeSingle();
    if (rErr) throw new Error(rErr.message);
    if (!route) throw new Error("Route not found");
    const durationMs = Number((route as any).duration_hrs ?? 4) * 3_600_000;

    // A chosen vehicle sets the seat count; a chosen driver brings their login (if any).
    const sbAdmin = (await admin()) as any;
    let capacity = data.capacity;
    if (data.vehicleId) {
      const { data: v, error } = await sbAdmin
        .from("vehicles")
        .select("capacity,status")
        .eq("id", data.vehicleId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!v) throw new Error("Vehicle not found");
      if (v.status === "maintenance") throw new Error("That vehicle is marked off road.");
      capacity = v.capacity;
    }
    let driverUserId: string | null = null;
    if (data.driverId) {
      const { data: d, error } = await sbAdmin
        .from("drivers")
        .select("user_id,active")
        .eq("id", data.driverId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!d) throw new Error("Driver not found");
      if (!d.active) throw new Error("That driver is marked inactive.");
      driverUserId = d.user_id ?? null;
    }

    const departures: string[] = [];
    for (let i = 0; i < data.days; i++) {
      const day = addDays(data.startDate, i);
      departures.push(new Date(`${day}T${data.time}:00+01:00`).toISOString());
    }
    const { data: existing, error: eErr } = await supabase
      .from("trips")
      .select("depart_at")
      .eq("route_id", data.routeId)
      .in("depart_at", departures);
    if (eErr) throw new Error(eErr.message);
    const have = new Set((existing ?? []).map((t: any) => new Date(t.depart_at).toISOString()));
    const rows = departures
      .filter((d) => !have.has(d))
      .filter((d) => new Date(d).getTime() > Date.now())
      .map((d) => ({
        route_id: data.routeId,
        park_id: data.parkId,
        depart_at: d,
        arrive_at: new Date(new Date(d).getTime() + durationMs).toISOString(),
        fare: data.fare,
        booking_fee: Math.min(data.fare, (route as any).booking_fee ?? RULES.bookingFee),
        capacity,
        vehicle_id: data.vehicleId ?? null,
        driver_id: data.driverId ?? null,
        driver_user_id: driverUserId,
        guaranteed: data.guaranteed,
        dropoff_point: data.dropoffPoint || (route as any).default_dropoff || null,
        status: "scheduled" as const,
      }));
    if (rows.length) {
      const { error } = await supabase.from("trips").insert(rows as any);
      if (error) throw new Error(error.message);
    }
    return { created: rows.length, skipped: departures.length - rows.length };
  });

// ------------------------------------------------------------------
// Admin: pilot desk
// ------------------------------------------------------------------

export type DeskPassenger = {
  full_name: string;
  phone: string | null;
  seat_no: number;
  checked_in: boolean;
};
export type DeskBooking = {
  id: string;
  reference: string;
  status: string;
  total: number;
  seats: number[];
  channel: string;
  source: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  created_at: string;
  paid_at: string | null;
  cancel_reason: string | null;
  refund_due: boolean;
  passengers: DeskPassenger[];
};
export type DeskTrip = {
  id: string;
  from: string;
  to: string;
  depart_at: string;
  status: string;
  capacity: number;
  fare: number;
  guaranteed: boolean;
  guarantee_cost: number;
  dropoff_point: string | null;
  booking_cutoff_at: string | null;
  park_name: string | null;
  bookings: DeskBooking[];
};

export const adminPilotDayFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<DeskTrip[]> => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const sb = await admin();
    await sb.rpc("pilot_expire_reservations", { _hold_minutes: RULES.holdMinutes });
    const { start, end } = lagosDayBounds(data.date);
    const { data: trips, error } = await supabase
      .from("trips")
      .select(
        "id,depart_at,status,capacity,fare,guaranteed,guarantee_cost,dropoff_point,booking_cutoff_at,routes!inner(origin,destination),parks(name)",
      )
      .gte("depart_at", start)
      .lte("depart_at", end)
      .order("depart_at");
    if (error) throw new Error(error.message);
    const ids = (trips ?? []).map((t: any) => t.id);
    let bookings: any[] = [];
    if (ids.length) {
      const { data: bRows, error: bErr } = await supabase
        .from("bookings")
        .select(
          "id,trip_id,reference,status,total,seats,channel,source,contact_name,contact_phone,created_at,paid_at,cancel_reason,refund_due,booking_passengers(full_name,phone,seat_no,checked_in)",
        )
        .in("trip_id", ids)
        .order("created_at");
      if (bErr) throw new Error(bErr.message);
      bookings = bRows ?? [];
    }
    return (trips ?? []).map((t: any) => ({
      id: t.id,
      from: t.routes.origin,
      to: t.routes.destination,
      depart_at: t.depart_at,
      status: t.status,
      capacity: t.capacity,
      fare: t.fare,
      guaranteed: !!t.guaranteed,
      guarantee_cost: t.guarantee_cost ?? 0,
      dropoff_point: t.dropoff_point ?? null,
      booking_cutoff_at: t.booking_cutoff_at ?? null,
      park_name: t.parks?.name ?? null,
      bookings: bookings
        .filter((b) => b.trip_id === t.id)
        .map((b) => ({
          id: b.id,
          reference: b.reference,
          status: b.status,
          total: b.total,
          seats: b.seats ?? [],
          channel: b.channel,
          source: b.source,
          contact_name: b.contact_name,
          contact_phone: b.contact_phone,
          created_at: b.created_at,
          paid_at: b.paid_at,
          cancel_reason: b.cancel_reason,
          refund_due: !!b.refund_due,
          passengers: ((b.booking_passengers ?? []) as DeskPassenger[]).sort(
            (x, y) => x.seat_no - y.seat_no,
          ),
        })),
    }));
  });

const bookingAction = z.enum([
  "confirm_paid",
  "mark_boarded",
  "mark_no_show",
  "cancel",
  "mark_refunded",
]);

export const adminBookingActionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        action: bookingAction,
        note: z.string().max(300).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    // All status changes run in SQL under the trip row lock, with strict
    // transition rules (see pilot_admin_booking_action).
    const sb = await admin();
    const { data: status, error } = await sb.rpc("pilot_admin_booking_action", {
      _booking_id: data.bookingId,
      _action: data.action,
      _note: data.note ?? undefined,
    });
    if (error) throw new Error(error.message.replace(/^.*?ERROR:\s*/, ""));
    const emailFor = {
      confirm_paid: "confirmed",
      cancel: "cancelled",
      mark_refunded: "refunded",
      mark_no_show: "no_show",
      mark_boarded: null,
    } as const;
    const kind = emailFor[data.action];
    if (kind) await sendJourneyEmail(kind, { id: data.bookingId });
    if (data.action === "confirm_paid") await notifyAdminBooking("paid", { id: data.bookingId });
    return { ok: true, status: status as string };
  });

export const adminTripUpdateFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        tripId: z.string().uuid(),
        guaranteed: z.boolean().optional(),
        guaranteeCost: z.number().int().min(0).max(1_000_000).optional(),
        status: z.enum(["scheduled", "boarding", "departed", "completed", "cancelled"]).optional(),
        dropoffPoint: z.string().trim().max(160).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const patch: TripUpdate = {};
    if (data.guaranteed !== undefined) patch.guaranteed = data.guaranteed;
    if (data.guaranteeCost !== undefined) patch.guarantee_cost = data.guaranteeCost;
    if (data.status !== undefined) patch.status = data.status;
    if (data.dropoffPoint !== undefined) patch.dropoff_point = data.dropoffPoint || null;
    const { error } = await supabase.from("trips").update(patch).eq("id", data.tripId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Stop rule: switch every future departure to "departs when full" (or back).
export const adminSetFutureGuaranteeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ guaranteed: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const { data: rows, error } = await supabase
      .from("trips")
      .update({ guaranteed: data.guaranteed })
      .gt("depart_at", new Date().toISOString())
      .in("status", ["scheduled", "boarding"])
      .select("id");
    if (error) throw new Error(error.message);
    return { updated: rows?.length ?? 0 };
  });

export type PilotMetrics = {
  seatsSold: number;
  bookingsPaid: number;
  gmv: number;
  noShows: number;
  customerCancels: number;
  paymentTimeouts: number;
  awaitingPayment: number;
  refundsDue: number;
  refundsDueAmount: number;
  reserveSpent: number;
  departures: number;
  departuresWithSales: number;
  seatsOffered: number;
  bySource: { source: string; seats: number }[];
  daily: { day: string; seats: number }[];
};

export const adminPilotMetricsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PilotMetrics> => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const nowIso = new Date().toISOString();
    const [{ data: bookings, error: bErr }, { data: trips, error: tErr }] = await Promise.all([
      supabase
        .from("bookings")
        .select("id,status,total,seats,source,cancel_reason,refund_due,trip_id,trips(depart_at)"),
      supabase
        .from("trips")
        .select("id,capacity,guarantee_cost,depart_at,status")
        .lte("depart_at", nowIso),
    ]);
    if (bErr) throw new Error(bErr.message);
    if (tErr) throw new Error(tErr.message);
    const bs = (bookings ?? []) as any[];
    const paid = bs.filter((b) => PAID_LIKE.includes(b.status));
    const seats = (b: any) => (b.seats ?? []).length;
    const bySource = new Map<string, number>();
    const daily = new Map<string, number>();
    for (const b of paid) {
      const k = b.source || "direct";
      bySource.set(k, (bySource.get(k) ?? 0) + seats(b));
      const dep = b.trips?.depart_at;
      if (dep) {
        const day = new Date(new Date(dep).getTime() + 3_600_000).toISOString().slice(0, 10);
        daily.set(day, (daily.get(day) ?? 0) + seats(b));
      }
    }
    const pastTrips = ((trips ?? []) as any[]).filter((t) => t.status !== "cancelled");
    const tripsWithSales = new Set(paid.map((b) => b.trip_id));
    const refunds = bs.filter((b) => b.refund_due);
    const reserveSpent = ((trips ?? []) as any[]).reduce((s, t) => s + (t.guarantee_cost ?? 0), 0);
    return {
      seatsSold: paid.reduce((s, b) => s + seats(b), 0),
      bookingsPaid: paid.length,
      gmv: paid.reduce((s, b) => s + (b.total ?? 0), 0),
      noShows: bs.filter((b) => b.status === "no_show").reduce((s, b) => s + seats(b), 0),
      customerCancels: bs.filter((b) => b.cancel_reason === "customer_cancel").length,
      paymentTimeouts: bs.filter((b) => b.cancel_reason === "payment_timeout").length,
      awaitingPayment: bs.filter((b) => b.status === "reserved").length,
      refundsDue: refunds.length,
      refundsDueAmount: refunds.reduce((s, b) => s + (b.total ?? 0), 0),
      reserveSpent,
      departures: pastTrips.length,
      departuresWithSales: pastTrips.filter((t) => tripsWithSales.has(t.id)).length,
      seatsOffered: pastTrips.reduce((s, t) => s + (t.capacity ?? 0), 0),
      bySource: [...bySource.entries()]
        .map(([source, s]) => ({ source, seats: s }))
        .sort((a, b) => b.seats - a.seats),
      daily: [...daily.entries()]
        .map(([day, s]) => ({ day, seats: s }))
        .sort((a, b) => a.day.localeCompare(b.day)),
    };
  });

export { ACTIVE as PILOT_ACTIVE_STATUSES };
