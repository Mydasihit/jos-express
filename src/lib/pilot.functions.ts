// Server functions for the 30-day pilot: guest checkout, public tickets,
// customer cancellation, departure scheduling and the admin pilot desk.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { notifyBookingReserved, notifyPlatformEvent } from "./notifications.functions";
import { PILOT, lagosDayBounds, toIntlPhone, maskPhone, addDays } from "./pilot.config";
import type { Database } from "@/integrations/supabase/types";

type BookingUpdate = Database["public"]["Tables"]["bookings"]["Update"];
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
  seats: z.array(z.number().int().positive().max(20)).min(1).max(6),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: phoneSchema,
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
      _hold_minutes: PILOT.holdMinutes,
    });
    if (error) {
      // Postgres RAISE messages are written for customers.
      throw new Error(error.message.replace(/^.*?ERROR:\s*/, ""));
    }
    const row = (rows ?? [])[0];
    if (!row) throw new Error("Could not create the booking. Please try again.");
    void notifyBookingReserved(row.o_booking_id);
    void notifyPlatformEvent("pilot_booking", `New booking ${row.o_reference} awaiting transfer`, [
      ["Reference", row.o_reference],
      ["Contact", `${data.contactName} · ${contactIntl}`],
      ["Seats", data.seats.join(", ")],
      ["Total", `₦${row.o_total.toLocaleString("en-NG")}`],
      ["Source", data.source || "direct"],
    ]);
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
    await sb.rpc("pilot_expire_reservations", { _hold_minutes: PILOT.holdMinutes });
    const { data: b, error } = await sb
      .from("bookings")
      .select(
        "id,reference,status,total,seats,created_at,paid_at,cancel_reason,contact_name,contact_phone,booking_passengers(full_name,seat_no),trips(id,depart_at,status,guaranteed,dropoff_point,booking_cutoff_at,routes(origin,destination),parks(name,address))",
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
              new Date(r.created_at).getTime() + PILOT.holdMinutes * 60_000,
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
        dropoff_point: t.dropoff_point ?? null,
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
      throw new Error(
        "Cancellations closed at 8pm the night before. A missed trip is not refundable.",
      );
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
    if (wasPaid) {
      void notifyPlatformEvent("refund_due", `Refund due: ${r.reference}`, [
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
    const [{ data: routes, error: rErr }, { data: parks, error: pErr }] = await Promise.all([
      supabase
        .from("routes")
        .select("id,origin,destination,duration_hrs,base_fare,active")
        .order("origin"),
      supabase.from("parks").select("id,name,status").order("name"),
    ]);
    if (rErr) throw new Error(rErr.message);
    if (pErr) throw new Error(pErr.message);
    return { routes: routes ?? [], parks: parks ?? [] };
  });

// One-click pilot setup: ensures Jos ⇄ Abuja routes and the pilot park exist.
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
          base_fare: PILOT.fare,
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
  capacity: z.number().int().min(1).max(20),
  guaranteed: z.boolean(),
  dropoffPoint: z.string().trim().max(160).optional(),
});

export const adminScheduleDeparturesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scheduleInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);
    const { data: route, error: rErr } = await supabase
      .from("routes")
      .select("id,duration_hrs")
      .eq("id", data.routeId)
      .maybeSingle();
    if (rErr) throw new Error(rErr.message);
    if (!route) throw new Error("Route not found");
    const durationMs = Number((route as any).duration_hrs ?? 4) * 3_600_000;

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
        booking_fee: 0,
        capacity: data.capacity,
        guaranteed: data.guaranteed,
        dropoff_point: data.dropoffPoint || null,
        status: "scheduled" as const,
      }));
    if (rows.length) {
      const { error } = await supabase.from("trips").insert(rows);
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
    await sb.rpc("pilot_expire_reservations", { _hold_minutes: PILOT.holdMinutes });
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
  "reinstate_paid",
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
    const { data: b, error } = await supabase
      .from("bookings")
      .select("id,status,seats,trip_id")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!b) throw new Error("Booking not found");
    const cur = (b as any).status as string;
    const now = new Date().toISOString();
    let patch: BookingUpdate = {};

    switch (data.action) {
      case "confirm_paid": {
        if (cur !== "reserved" && !(cur === "cancelled"))
          throw new Error(`Cannot confirm payment on a ${cur} booking`);
        if (cur === "cancelled") {
          // A transfer arrived after the hold expired: reinstate only if the seats are still free.
          const { data: others } = await supabase
            .from("bookings")
            .select("seats")
            .eq("trip_id", (b as any).trip_id)
            .not("status", "in", "(cancelled,refunded)");
          const taken = new Set<number>();
          for (const o of others ?? [])
            for (const s of ((o as any).seats ?? []) as number[]) taken.add(s);
          if (((b as any).seats as number[]).some((s) => taken.has(s))) {
            throw new Error("Those seats were resold. Refund this transfer or move the passenger.");
          }
        }
        patch = { status: "paid", paid_at: now, cancel_reason: null, cancelled_at: null };
        break;
      }
      case "reinstate_paid":
        patch = { status: "paid", cancel_reason: null, cancelled_at: null };
        break;
      case "mark_boarded":
        patch = { status: "boarded" };
        break;
      case "mark_no_show":
        if (!["paid", "checked_in"].includes(cur))
          throw new Error("Only paid bookings can be marked as no-show");
        patch = { status: "no_show" };
        break;
      case "cancel":
        patch = {
          status: "cancelled",
          cancel_reason: "admin_cancel",
          cancelled_at: now,
          refund_due: PAID_LIKE.includes(cur),
        };
        break;
      case "mark_refunded":
        patch = { status: "refunded", refund_due: false };
        break;
    }
    if (data.note) patch.admin_note = data.note;
    const { error: uErr } = await supabase.from("bookings").update(patch).eq("id", data.bookingId);
    if (uErr) throw new Error(uErr.message);
    if (data.action === "mark_boarded") {
      await supabase
        .from("booking_passengers")
        .update({ checked_in: true })
        .eq("booking_id", data.bookingId);
    }
    return { ok: true };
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
