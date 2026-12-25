// Notification dispatch. Each `notify*` function loads what it needs via
// the admin client and fires one or more emails. Sends are best-effort:
// any failure is logged and swallowed so it can never roll back the
// user-facing DB write that triggered it.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendEmail } from "./email/client";
import { sendPush } from "./push/send";
import { fmtLagosDateTime } from "./pilot.config";
import type { JourneyKind } from "./email/journey.server";
import {
  adminAlertEmail,
  driverNewPassengerEmail,
  waybillCreatedEmail,
  waybillStatusEmail,
  welcomeEmail,
} from "./email/templates";

function adminRecipients(): string[] {
  const raw = process.env.ADMIN_ALERT_EMAIL ?? "";
  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

async function notifyAdminInternal(
  event: string,
  summary: string,
  fields?: Array<[string, string]>,
) {
  const to = adminRecipients();
  if (to.length === 0) return;
  const t = adminAlertEmail({ event, summary, fields });
  await sendEmail({
    to,
    subject: t.subject,
    html: t.html,
    tags: [{ name: "type", value: "admin_alert" }],
  });
}

// --- Public admin alert (called from client after non-server events) ---
export const notifyAdminFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        event: z.string().min(1).max(80),
        summary: z.string().min(1).max(200),
        fields: z
          .array(z.tuple([z.string(), z.string()]))
          .max(20)
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await notifyAdminInternal(data.event, data.summary, data.fields);
    return { ok: true };
  });

// --- Welcome email (idempotent via profiles.welcomed_at) ---
export const sendWelcomeIfNeededFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: p, error } = await supabase
      .from("profiles")
      .select("full_name, email, welcomed_at")
      .eq("id", userId)
      .maybeSingle();
    if (error || !p) return { ok: false };
    if (p.welcomed_at || !p.email) return { ok: true, skipped: true };
    const { paystackEnabled } = await import("./payments/paystack.server");
    const t = welcomeEmail({ name: p.full_name ?? "", payOnline: paystackEnabled() });
    const res = await sendEmail({
      to: p.email,
      subject: t.subject,
      html: t.html,
      idempotencyKey: `welcome-${userId}`,
      tags: [{ name: "type", value: "welcome" }],
    });
    if (res.ok) {
      await supabase
        .from("profiles")
        .update({ welcomed_at: new Date().toISOString() })
        .eq("id", userId);
      await notifyAdminInternal("new_user", `New user signed up: ${p.email}`, [
        ["Name", p.full_name ?? "(no name)"],
        ["Email", p.email],
      ]);
    }
    return { ok: res.ok };
  });

// --- Customer booking-journey email (held, confirmed, cancelled, ...) ---
// Best-effort and idempotent per booking + kind; see email/journey.server.ts.
export async function sendJourneyEmail(
  kind: JourneyKind,
  by: { id: string } | { reference: string },
): Promise<boolean> {
  try {
    const { sendBookingEmail } = await import("./email/journey.server");
    return await sendBookingEmail(kind, by);
  } catch (err) {
    console.error(`[notify] journey ${kind} failed`, err);
    return false;
  }
}

// --- Booking reservation (called from createBookingFn / walk-in) ---
export async function notifyBookingReserved(bookingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: booking } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, reference, seats, total, channel, status, created_at, passenger_user_id, booking_passengers(full_name, phone), trips(id, depart_at, booking_cutoff_at, capacity, seats_taken, driver_user_id, park_id, routes(origin, destination), parks(name))",
      )
      .eq("id", bookingId)
      .maybeSingle();
    if (!booking) return;
    const trip: any = booking.trips;
    const route = trip?.routes ?? {};
    const pax = (booking.booking_passengers ?? [])[0] as any;

    // 1) Customer email: "seat on hold" or, if already paid, "you're booked".
    const paid = ["paid", "checked_in", "boarded", "completed"].includes(
      String((booking as any).status ?? ""),
    );
    await sendJourneyEmail(paid ? "confirmed" : "held", { id: booking.id });

    // Push: booking confirmed
    if (booking.passenger_user_id) {
      void sendPush({
        userIds: [booking.passenger_user_id],
        title: "Booking confirmed",
        body: `${route.origin ?? ""} → ${route.destination ?? ""} · Seat ${(booking.seats ?? []).join(", ")} · Ref ${booking.reference}`,
        url: `/booking/${booking.reference}`,
        data: { type: "booking_confirmed", reference: booking.reference },
      });
    }

    // 2) Driver notification
    if (trip?.driver_user_id) {
      const { data: driverProf } = await supabaseAdmin
        .from("profiles")
        .select("email, full_name")
        .eq("id", trip.driver_user_id)
        .maybeSingle();
      if (driverProf?.email) {
        const t = driverNewPassengerEmail({
          driverName: driverProf.full_name ?? "",
          passengerName: pax?.full_name ?? "Passenger",
          seats: booking.seats ?? [],
          origin: route.origin ?? "",
          destination: route.destination ?? "",
          departAt: trip.depart_at,
          reference: booking.reference,
          seatsRemaining: Math.max(0, (trip.capacity ?? 0) - (trip.seats_taken ?? 0)),
        });
        await sendEmail({
          to: driverProf.email,
          subject: t.subject,
          html: t.html,
          idempotencyKey: `booking-driver-${booking.id}`,
          tags: [{ name: "type", value: "driver_new_passenger" }],
        });
      }
    }
  } catch (err) {
    console.error("[notify] notifyBookingReserved failed", err);
  }
}

// --- Booking checked-in at park ---
export async function notifyBookingCheckedIn(bookingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, reference, seats, passenger_user_id, trips(routes(origin, destination), parks(name))",
      )
      .eq("id", bookingId)
      .maybeSingle();
    if (!b || !b.passenger_user_id) return;
    const trip: any = b.trips;
    const route = trip?.routes ?? {};
    void sendPush({
      userIds: [b.passenger_user_id],
      title: "Checked in ✓",
      body: `You're checked in for ${route.origin ?? ""} → ${route.destination ?? ""}. Please head to the boarding gate.`,
      url: `/booking/${b.reference}`,
      data: { type: "checked_in", reference: b.reference },
    });
  } catch (err) {
    console.error("[notify] notifyBookingCheckedIn failed", err);
  }
}

// --- Trip status change (departed / cancelled / delayed / completed) ---
export async function notifyTripStatusChanged(tripId: string, status: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: trip } = await supabaseAdmin
      .from("trips")
      .select("id, depart_at, routes(origin, destination)")
      .eq("id", tripId)
      .maybeSingle();
    if (!trip) return;
    const route: any = trip.routes ?? {};
    const { data: bookings } = await supabaseAdmin
      .from("bookings")
      .select("passenger_user_id, reference")
      .eq("trip_id", tripId)
      .in("status", ["reserved", "paid", "checked_in"]);
    const passengerIds = Array.from(
      new Set(((bookings ?? []) as any[]).map((b) => b.passenger_user_id).filter(Boolean)),
    ) as string[];
    if (passengerIds.length === 0) return;

    const routeLabel = `${route.origin ?? ""} → ${route.destination ?? ""}`;
    let title = "Trip update";
    let body = `${routeLabel} status: ${status}`;
    if (status === "departed") {
      title = "Trip departed 🚌";
      body = `Your trip ${routeLabel} has departed. Safe travels!`;
    } else if (status === "cancelled") {
      title = "Trip cancelled";
      body = `We're sorry — ${routeLabel} was cancelled. Any payment will be refunded within 24h.`;
    } else if (status === "boarding") {
      title = "Boarding now";
      body = `${routeLabel} is boarding. Please proceed to the gate.`;
    } else if (status === "completed") {
      title = "Trip completed";
      body = `You've arrived — thanks for travelling with Jos Express.`;
    }
    void sendPush({
      userIds: passengerIds,
      title,
      body,
      url: `/tickets`,
      data: { type: "trip_status", tripId, status },
    });
  } catch (err) {
    console.error("[notify] notifyTripStatusChanged failed", err);
  }
}

// --- Departure reminder (used by pg_cron hook) ---
export async function notifyDepartureReminderPush(
  passengerUserId: string,
  opts: {
    reference: string;
    origin: string;
    destination: string;
    departAt: string;
  },
) {
  try {
    const when = new Date(opts.departAt).toLocaleTimeString("en-NG", {
      hour: "2-digit",
      minute: "2-digit",
    });
    await sendPush({
      userIds: [passengerUserId],
      title: "Departure reminder ⏰",
      body: `${opts.origin} → ${opts.destination} departs around ${when}. Head to the park.`,
      url: `/booking/${opts.reference}`,
      data: { type: "departure_reminder", reference: opts.reference },
    });
  } catch (err) {
    console.error("[notify] notifyDepartureReminderPush failed", err);
  }
}

// --- Waybill created ---
export async function notifyWaybillCreated(waybillId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: w } = await supabaseAdmin
      .from("waybills")
      .select(
        "id, code, sender_user_id, sender_name, receiver_name, from_city, to_city, weight_kg, fee",
      )
      .eq("id", waybillId)
      .maybeSingle();
    if (!w) return;
    let email: string | null = null;
    if (w.sender_user_id) {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("email")
        .eq("id", w.sender_user_id)
        .maybeSingle();
      email = prof?.email ?? null;
    }
    if (email) {
      const t = waybillCreatedEmail({
        senderName: w.sender_name ?? "",
        code: w.code,
        fromCity: w.from_city ?? "",
        toCity: w.to_city ?? "",
        receiverName: w.receiver_name ?? "",
        weightKg: Number(w.weight_kg ?? 0),
        fee: Number(w.fee ?? 0),
      });
      await sendEmail({
        to: email,
        subject: t.subject,
        html: t.html,
        idempotencyKey: `waybill-${w.id}`,
        tags: [{ name: "type", value: "waybill_created" }],
      });
    }
    await notifyAdminInternal("new_waybill", `${w.code}: ${w.from_city} \u2192 ${w.to_city}`, [
      ["Sender", w.sender_name ?? ""],
      ["Receiver", w.receiver_name ?? ""],
      ["Weight", `${w.weight_kg} kg`],
      ["Fee", `\u20A6${Number(w.fee ?? 0).toLocaleString("en-NG")}`],
    ]);
  } catch (err) {
    console.error("[notify] notifyWaybillCreated failed", err);
  }
}

// --- Waybill status change ---
export async function notifyWaybillStatusChanged(waybillId: string, status: string, note?: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: w } = await supabaseAdmin
      .from("waybills")
      .select(
        "id, code, sender_user_id, sender_name, receiver_name, receiver_phone, from_city, to_city",
      )
      .eq("id", waybillId)
      .maybeSingle();
    if (!w) return;
    const recipients: string[] = [];
    if (w.sender_user_id) {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("email")
        .eq("id", w.sender_user_id)
        .maybeSingle();
      if (prof?.email) recipients.push(prof.email);
    }
    if (recipients.length === 0) return;
    const t = waybillStatusEmail({
      recipientName: w.sender_name ?? "",
      code: w.code,
      status,
      fromCity: w.from_city ?? "",
      toCity: w.to_city ?? "",
      note: note ?? null,
    });
    await sendEmail({
      to: recipients,
      subject: t.subject,
      html: t.html,
      idempotencyKey: `waybill-${w.id}-${status}`,
      tags: [{ name: "type", value: "waybill_status" }],
    });
  } catch (err) {
    console.error("[notify] notifyWaybillStatusChanged failed", err);
  }
}

// --- Park / driver / role events (fired from admin flows) ---
export async function notifyPlatformEvent(
  event: string,
  summary: string,
  fields?: Array<[string, string]>,
) {
  try {
    await notifyAdminInternal(event, summary, fields);
  } catch (err) {
    console.error(`[notify] admin alert ${event} failed`, err);
  }
}

// --- Admin email for each booking: when it's made, and when it's paid ---
// Awaited by callers: on serverless, work left running after the response
// can be frozen and the email never sent.
export async function notifyAdminBooking(
  stage: "new" | "paid",
  by: { id: string } | { reference: string },
) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = (supabaseAdmin as any)
      .from("bookings")
      .select(
        "id, reference, seats, total, status, channel, source, payment_method, contact_name, contact_phone, contact_email, created_at, booking_passengers(full_name, seat_no), trips(depart_at, booking_cutoff_at, seats_taken, capacity, routes(origin, destination), parks(name))",
      );
    q = "id" in by ? q.eq("id", by.id) : q.eq("reference", by.reference);
    const { data: b } = await q.maybeSingle();
    if (!b) return;
    const t = b.trips ?? {};
    const naira = (n: number) => `\u20A6${Number(n ?? 0).toLocaleString("en-NG")}`;
    const when = t.depart_at
      ? new Date(t.depart_at).toLocaleString("en-NG", {
          timeZone: "Africa/Lagos",
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
      : "?";
    const route = `${t.routes?.origin ?? "?"} \u2192 ${t.routes?.destination ?? "?"}`;
    const passengers = (
      (b.booking_passengers ?? []) as Array<{ full_name: string; seat_no: number }>
    )
      .sort((x, y) => x.seat_no - y.seat_no)
      .map((p) => `Seat ${p.seat_no}: ${p.full_name}`)
      .join("; ");
    // A "new" booking that is still reserved has not been paid for.
    const unpaid = stage === "new" && b.status === "reserved";
    const event = stage === "paid" ? "Booking paid" : unpaid ? "Not paid yet" : "New booking";
    let heldUntil: string | null = null;
    if (unpaid && b.channel === "online" && b.created_at) {
      const { loadRules } = await import("./rules.server");
      const { holdMinutes } = await loadRules();
      const end = new Date(b.created_at).getTime() + holdMinutes * 60_000;
      const cutoff = t.booking_cutoff_at ? new Date(t.booking_cutoff_at).getTime() : end;
      heldUntil = fmtLagosDateTime(new Date(Math.min(end, cutoff)).toISOString());
    }
    const fields: Array<[string, string]> = [
      ["Reference", b.reference],
      ["Trip", `${route}, ${when}`],
      ["Park", t.parks?.name ?? "?"],
      ["Passengers", passengers || (b.seats ?? []).join(", ")],
      [
        "Contact",
        [b.contact_name, b.contact_phone, b.contact_email].filter(Boolean).join(" \u00B7 "),
      ],
      ["Total", naira(b.total)],
      [
        "Status",
        stage === "paid"
          ? `Paid${b.payment_method ? ` (${b.payment_method})` : ""}`
          : unpaid
            ? "NOT PAID YET. The seat is only held."
            : String(b.status),
      ],
      ...(heldUntil
        ? ([["Held until", `${heldUntil}, then released if unpaid`]] as Array<[string, string]>)
        : []),
      ["Car", `${t.seats_taken ?? "?"} of ${t.capacity ?? "?"} seats taken`],
      ["Source", b.source || (b.channel === "walk_in" ? "walk-in" : "direct")],
    ];
    const summary =
      stage === "paid"
        ? `${b.reference} paid: ${naira(b.total)}, ${route} ${when}`
        : `${b.reference}: ${(b.seats ?? []).length} seat${(b.seats ?? []).length === 1 ? "" : "s"}, ${route} ${when}`;
    await notifyAdminInternal(event, summary, fields);
  } catch (err) {
    console.error(`[notify] admin booking ${stage} failed`, err);
  }
}
