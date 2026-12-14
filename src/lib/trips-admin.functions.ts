// Super-admin trip management: list and edit departures, open/close sales,
// cancel a departure, move bookings, fix passenger details, and the weekly
// timetable. Writes go through the service role after a super_admin check;
// seat-changing work runs in locked SQL functions.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lagosDayBounds, toIntlPhone, type SeatLayout } from "./pilot.config";
import { notifyPlatformEvent, sendJourneyEmail } from "./notifications.functions";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Forbidden");
}

async function admin(): Promise<any> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const clean = (msg: string) => msg.replace(/^.*?ERROR:\s*/, "");
const ACTIVE = ["reserved", "paid", "checked_in"];

export type AdminTrip = {
  id: string;
  route_id: string;
  from: string;
  to: string;
  depart_at: string;
  booking_cutoff_at: string | null;
  status: string;
  fare: number;
  capacity: number;
  seats_taken: number;
  paid_seats: number;
  guaranteed: boolean;
  dropoff_point: string | null;
  park_id: string | null;
  park_name: string | null;
  vehicle_id: string | null;
  vehicle_label: string | null;
  driver_id: string | null;
  driver_name: string | null;
  schedule_id: string | null;
  sales_open: boolean;
};

/** Departures in a date range (Lagos days), plus everything the edit forms need. */
export const adminTripsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        routeId: z.string().uuid().optional(),
        includeCancelled: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    let q = sb
      .from("trips")
      .select(
        "id, route_id, depart_at, booking_cutoff_at, status, fare, capacity, seats_taken, guaranteed, dropoff_point, park_id, vehicle_id, driver_id, schedule_id, retired_at, routes(origin, destination), parks(name), vehicles(plate, type), drivers(full_name), bookings(seats, status)",
      )
      .gte("depart_at", lagosDayBounds(data.from).start)
      .lte("depart_at", lagosDayBounds(data.to).end)
      .is("retired_at", null)
      .order("depart_at");
    if (data.routeId) q = q.eq("route_id", data.routeId);
    if (!data.includeCancelled) q = q.neq("status", "cancelled");
    const [{ data: rows, error }, routes, parks, vehicles, drivers] = await Promise.all([
      q,
      sb.from("routes").select("id, origin, destination, base_fare, active").order("origin"),
      sb.from("parks").select("id, name").order("name"),
      sb
        .from("vehicles")
        .select("id, plate, type, capacity, status")
        .neq("status", "maintenance")
        .order("plate"),
      sb.from("drivers").select("id, full_name").eq("active", true).order("full_name"),
    ]);
    if (error) throw new Error(error.message);
    const now = Date.now();
    const trips: AdminTrip[] = (rows ?? []).map((t: any) => {
      const cutoff = t.booking_cutoff_at ?? t.depart_at;
      return {
        id: t.id,
        route_id: t.route_id,
        from: t.routes?.origin ?? "",
        to: t.routes?.destination ?? "",
        depart_at: t.depart_at,
        booking_cutoff_at: t.booking_cutoff_at,
        status: t.status,
        fare: t.fare,
        capacity: t.capacity,
        seats_taken: t.seats_taken ?? 0,
        paid_seats: (t.bookings ?? [])
          .filter((b: any) => ["paid", "checked_in", "boarded", "completed"].includes(b.status))
          .reduce((s: number, b: any) => s + (b.seats?.length ?? 0), 0),
        guaranteed: !!t.guaranteed,
        dropoff_point: t.dropoff_point,
        park_id: t.park_id,
        park_name: t.parks?.name ?? null,
        vehicle_id: t.vehicle_id,
        vehicle_label: t.vehicles ? `${t.vehicles.plate} · ${t.vehicles.type}` : null,
        driver_id: t.driver_id,
        driver_name: t.drivers?.full_name ?? null,
        schedule_id: t.schedule_id,
        sales_open:
          ["scheduled", "boarding"].includes(t.status) && new Date(cutoff).getTime() > now,
      };
    });
    return {
      trips,
      routes: (routes.data ?? []) as Array<{
        id: string;
        origin: string;
        destination: string;
        base_fare: number;
        active: boolean;
      }>,
      parks: (parks.data ?? []) as Array<{ id: string; name: string }>,
      vehicles: (vehicles.data ?? []) as Array<{
        id: string;
        plate: string;
        type: string;
        capacity: number;
      }>,
      drivers: (drivers.data ?? []) as Array<{ id: string; full_name: string | null }>,
    };
  });

export type TripBooking = {
  id: string;
  reference: string;
  status: string;
  seats: number[];
  total: number;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  refund_due: boolean;
  passengers: Array<{ id: string; full_name: string; phone: string | null; seat_no: number }>;
};

/** One departure with its bookings and passengers, and the seats still free. */
export const adminTripDetailFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data: t, error } = await sb
      .from("trips")
      .select("id, capacity, vehicles(front_seats, seats_per_row)")
      .eq("id", data.tripId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!t) throw new Error("Departure not found");
    const { data: bookings, error: bErr } = await sb
      .from("bookings")
      .select(
        "id, reference, status, seats, total, contact_name, contact_phone, contact_email, refund_due, booking_passengers(id, full_name, phone, seat_no)",
      )
      .eq("trip_id", data.tripId)
      .order("created_at");
    if (bErr) throw new Error(bErr.message);
    const list: TripBooking[] = (bookings ?? []).map((b: any) => ({
      ...b,
      seats: b.seats ?? [],
      refund_due: !!b.refund_due,
      passengers: (b.booking_passengers ?? []).sort((x: any, y: any) => x.seat_no - y.seat_no),
    }));
    const taken = list
      .filter((b) => ACTIVE.includes(b.status) || b.status === "boarded")
      .flatMap((b) => b.seats);
    return {
      capacity: t.capacity as number,
      layout: (t.vehicles
        ? { front: t.vehicles.front_seats, perRow: t.vehicles.seats_per_row }
        : null) as SeatLayout | null,
      taken,
      bookings: list,
    };
  });

const editInput = z.object({
  tripId: z.string().uuid(),
  departAt: z.string().datetime({ offset: true }).optional(),
  fare: z.number().int().min(0).max(1_000_000).optional(),
  capacity: z.number().int().min(1).max(100).optional(),
  vehicleId: z.string().uuid().nullable().optional(),
  driverId: z.string().uuid().nullable().optional(),
  parkId: z.string().uuid().nullable().optional(),
  dropoffPoint: z.string().trim().max(160).nullable().optional(),
  guaranteed: z.boolean().optional(),
  status: z.enum(["scheduled", "boarding", "departed", "completed"]).optional(),
  /** Tell booked passengers when the time changes (default true). */
  notify: z.boolean().optional(),
});

/** Edit a departure. Guards seats already sold; emails passengers on a time change. */
export const adminEditTripFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => editInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data: trip, error } = await sb
      .from("trips")
      .select("id, depart_at, status, capacity, route_id, routes(duration_hrs)")
      .eq("id", data.tripId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!trip) throw new Error("Departure not found");
    if (trip.status === "cancelled") throw new Error("This departure is cancelled.");

    const patch: Record<string, unknown> = {};
    // Vehicle sets the seat count unless a count is given explicitly.
    let capacity = data.capacity;
    if (data.vehicleId !== undefined) {
      patch.vehicle_id = data.vehicleId;
      if (data.vehicleId && capacity === undefined) {
        const { data: v } = await sb
          .from("vehicles")
          .select("capacity, status")
          .eq("id", data.vehicleId)
          .maybeSingle();
        if (!v) throw new Error("Vehicle not found");
        if (v.status === "maintenance") throw new Error("That vehicle is marked off road.");
        capacity = v.capacity;
      }
    }
    if (capacity !== undefined && capacity !== trip.capacity) {
      const { data: bks } = await sb
        .from("bookings")
        .select("seats, status")
        .eq("trip_id", trip.id);
      const used = (bks ?? [])
        .filter((b: any) => [...ACTIVE, "boarded"].includes(b.status))
        .flatMap((b: any) => b.seats ?? []) as number[];
      const highest = used.length ? Math.max(...used) : 0;
      if (highest > capacity)
        throw new Error(
          `Seat ${highest} is booked, so this departure needs at least ${highest} seats. Move that passenger first.`,
        );
      patch.capacity = capacity;
    }
    if (data.driverId !== undefined) {
      patch.driver_id = data.driverId;
      let userId: string | null = null;
      if (data.driverId) {
        const { data: d } = await sb
          .from("drivers")
          .select("user_id")
          .eq("id", data.driverId)
          .maybeSingle();
        if (!d) throw new Error("Driver not found");
        userId = d.user_id ?? null;
      }
      patch.driver_user_id = userId;
    }
    if (data.fare !== undefined) patch.fare = data.fare; // new bookings only
    if (data.parkId !== undefined) patch.park_id = data.parkId;
    if (data.dropoffPoint !== undefined) patch.dropoff_point = data.dropoffPoint || null;
    if (data.guaranteed !== undefined) patch.guaranteed = data.guaranteed;
    if (data.status !== undefined) patch.status = data.status;
    let timeChanged = false;
    if (data.departAt && new Date(data.departAt).getTime() !== new Date(trip.depart_at).getTime()) {
      if (["departed", "completed"].includes(trip.status))
        throw new Error("This departure has already left.");
      patch.depart_at = new Date(data.departAt).toISOString();
      patch.arrive_at = new Date(
        new Date(data.departAt).getTime() + Number(trip.routes?.duration_hrs ?? 4) * 3_600_000,
      ).toISOString();
      timeChanged = true;
    }
    // A hand-edited departure leaves the timetable, so timetable edits won't undo it.
    if (Object.keys(patch).length) patch.schedule_id = null;
    else return { ok: true, notified: 0 };

    const { error: uErr } = await sb.from("trips").update(patch).eq("id", trip.id);
    if (uErr) throw new Error(clean(uErr.message));

    let notified = 0;
    if (timeChanged && data.notify !== false) {
      const { sendTripChangeEmail } = await import("./email/journey.server");
      const { data: bks } = await sb
        .from("bookings")
        .select("id")
        .eq("trip_id", trip.id)
        .in("status", ACTIVE);
      for (const b of bks ?? [])
        if (await sendTripChangeEmail(b.id, "time", trip.depart_at)) notified++;
    }
    return { ok: true, notified };
  });

/** Close sales now, or reopen them (back to the usual cut-off). */
export const adminSetSalesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ tripId: z.string().uuid(), open: z.boolean() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    // NULL makes the trigger recompute the usual cut-off from the rules.
    const { data: t, error } = await sb
      .from("trips")
      .update({ booking_cutoff_at: data.open ? null : new Date().toISOString() })
      .eq("id", data.tripId)
      .select("booking_cutoff_at, depart_at")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!t) throw new Error("Departure not found");
    const stillClosed =
      data.open && new Date(t.booking_cutoff_at ?? t.depart_at).getTime() <= Date.now();
    return { ok: true, stillClosed };
  });

/** Cancel a departure: cancels its bookings, emails passengers, flags refunds. */
export const adminCancelTripFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ tripId: z.string().uuid(), note: z.string().trim().max(200).optional() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data: rows, error } = await sb.rpc("admin_cancel_trip", {
      _trip: data.tripId,
      _note: data.note ?? null,
    });
    if (error) throw new Error(clean(error.message));
    const hit = (rows ?? []) as Array<{ o_booking_id: string; o_was_paid: boolean }>;
    let emailed = 0;
    for (const r of hit) if (await sendJourneyEmail("cancelled", { id: r.o_booking_id })) emailed++;
    const refunds = hit.filter((r) => r.o_was_paid).length;
    if (refunds)
      await notifyPlatformEvent("refund_due", `Departure cancelled: ${refunds} refund(s) due`, [
        ["Bookings cancelled", String(hit.length)],
        ["Refunds due", String(refunds)],
      ]);
    return { cancelled: hit.length, refunds, emailed };
  });

/** Move one booking to another departure (same number of seats). */
export const adminMoveBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        toTripId: z.string().uuid(),
        seats: z.array(z.number().int().min(1).max(100)).min(1).max(20),
        notify: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data: before } = await sb
      .from("bookings")
      .select("trips(depart_at)")
      .eq("id", data.bookingId)
      .maybeSingle();
    const { error } = await sb.rpc("admin_move_booking", {
      _booking_id: data.bookingId,
      _to_trip: data.toTripId,
      _seats: data.seats,
    });
    if (error) throw new Error(clean(error.message));
    let notified = false;
    if (data.notify !== false && before?.trips?.depart_at) {
      const { sendTripChangeEmail } = await import("./email/journey.server");
      notified = await sendTripChangeEmail(data.bookingId, "moved", before.trips.depart_at);
    }
    return { ok: true, notified };
  });

/** Fix a passenger's name or phone. */
export const adminUpdatePassengerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        passengerId: z.string().uuid(),
        fullName: z.string().trim().min(2).max(80),
        phone: z.string().trim().max(20).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    let phone: string | null = null;
    if (data.phone) {
      phone = toIntlPhone(data.phone);
      if (!phone) throw new Error("Enter a valid Nigerian phone number");
    }
    const { error } = await sb
      .from("booking_passengers")
      .update({ full_name: data.fullName, phone })
      .eq("id", data.passengerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ------------------------------------------------------------------
// Timetable
// ------------------------------------------------------------------

export type Schedule = {
  id: string;
  route_id: string;
  route_label: string;
  park_id: string | null;
  weekdays: number[];
  depart_time: string;
  fare: number;
  capacity: number;
  vehicle_id: string | null;
  driver_id: string | null;
  guaranteed: boolean;
  dropoff_point: string | null;
  active: boolean;
  starts_on: string;
  ends_on: string | null;
  upcoming: number;
};

export const adminSchedulesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const now = new Date().toISOString();
    const [{ data, error }, trips] = await Promise.all([
      sb.from("trip_schedules").select("*, routes(origin, destination)").order("depart_time"),
      sb
        .from("trips")
        .select("schedule_id")
        .not("schedule_id", "is", null)
        .gt("depart_at", now)
        .neq("status", "cancelled"),
    ]);
    if (error) throw new Error(error.message);
    return ((data ?? []) as any[]).map((s) => ({
      ...s,
      depart_time: String(s.depart_time).slice(0, 5),
      route_label: `${s.routes?.origin ?? "?"} → ${s.routes?.destination ?? "?"}`,
      upcoming: (trips.data ?? []).filter((t: any) => t.schedule_id === s.id).length,
    })) as Schedule[];
  });

const scheduleInput = z.object({
  id: z.string().uuid().optional(),
  route_id: z.string().uuid(),
  park_id: z.string().uuid().nullable().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  depart_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  fare: z.number().int().min(0).max(1_000_000),
  capacity: z.number().int().min(1).max(100),
  vehicle_id: z.string().uuid().nullable().optional(),
  driver_id: z.string().uuid().nullable().optional(),
  guaranteed: z.boolean(),
  dropoff_point: z.string().trim().max(160).nullable().optional(),
  active: z.boolean(),
  starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ends_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

/**
 * Save a timetable row, then bring its future empty departures in line:
 * matching ones are updated, ones that no longer fit are retired (cancelled,
 * never deleted), and missing ones are created. Departures with bookings
 * are left alone and reported.
 */
export const adminUpsertScheduleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scheduleInput.parse(i))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { id, ...rest } = data;
    const row = {
      ...rest,
      weekdays: [...new Set(rest.weekdays)].sort(),
      park_id: rest.park_id || null,
      vehicle_id: rest.vehicle_id || null,
      driver_id: rest.driver_id || null,
      dropoff_point: rest.dropoff_point || null,
      ends_on: rest.ends_on || null,
    };
    if (row.vehicle_id) {
      const { data: v } = await sb
        .from("vehicles")
        .select("capacity")
        .eq("id", row.vehicle_id)
        .maybeSingle();
      if (v) row.capacity = v.capacity;
    }
    let scheduleId = id;
    if (id) {
      const { error } = await sb.from("trip_schedules").update(row).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const { data: ins, error } = await sb
        .from("trip_schedules")
        .insert(row)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      scheduleId = ins.id;
    }

    let updated = 0;
    let retired = 0;
    let keptWithBookings = 0;
    if (id) {
      const { data: future, error: fErr } = await sb
        .from("trips")
        .select("id, depart_at, seats_taken, status, bookings(id)")
        .eq("schedule_id", id)
        .gt("depart_at", new Date().toISOString())
        .neq("status", "cancelled");
      if (fErr) throw new Error(fErr.message);
      let driverUser: string | null = null;
      if (row.driver_id) {
        const { data: d } = await sb
          .from("drivers")
          .select("user_id")
          .eq("id", row.driver_id)
          .maybeSingle();
        driverUser = d?.user_id ?? null;
      }
      for (const t of future ?? []) {
        if ((t.bookings ?? []).length > 0) {
          keptWithBookings++;
          continue;
        }
        const local = new Date(new Date(t.depart_at).getTime() + 3_600_000); // Lagos = UTC+1
        const fits =
          row.active &&
          row.weekdays.includes(local.getUTCDay()) &&
          local.toISOString().slice(11, 16) === row.depart_time &&
          local.toISOString().slice(0, 10) >= row.starts_on &&
          (!row.ends_on || local.toISOString().slice(0, 10) <= row.ends_on);
        if (fits) {
          const { error } = await sb
            .from("trips")
            .update({
              fare: row.fare,
              capacity: row.capacity,
              vehicle_id: row.vehicle_id,
              driver_id: row.driver_id,
              driver_user_id: driverUser,
              park_id: row.park_id,
              guaranteed: row.guaranteed,
              dropoff_point: row.dropoff_point,
            })
            .eq("id", t.id);
          if (error) throw new Error(error.message);
          updated++;
        } else {
          const { error } = await sb
            .from("trips")
            .update({ status: "cancelled", retired_at: new Date().toISOString() })
            .eq("id", t.id);
          if (error) throw new Error(error.message);
          retired++;
        }
      }
    }
    const { data: created, error: gErr } = await sb.rpc("generate_scheduled_trips", {});
    if (gErr) throw new Error(clean(gErr.message));
    return { id: scheduleId, created: Number(created ?? 0), updated, retired, keptWithBookings };
  });

/** Run the timetable now (it also runs every night). */
export const adminGenerateTripsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data, error } = await sb.rpc("generate_scheduled_trips", {});
    if (error) throw new Error(clean(error.message));
    return { created: Number(data ?? 0) };
  });
