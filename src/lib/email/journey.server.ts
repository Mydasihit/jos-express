// Booking-journey emails: one function per moment in a customer's trip,
// plus the scheduler that sends the time-based ones (reminders, follow-ups,
// retention). Server-only.
//
// Every send is claimed first in public.email_log (unique per booking and
// kind), so overlapping runs or retries never email anyone twice. A failed
// send releases its claim and is retried on the next run.

import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendEmail } from "./client";
import {
  SITE,
  bookingConfirmationEmail,
  cancelledEmail,
  departureReminderEmail,
  feedbackEmail,
  holdExpiredEmail,
  nightBeforeEmail,
  noShowEmail,
  rebookEmail,
  tripChangedEmail,
  refundSentEmail,
  winbackEmail,
  type TripInfo,
} from "./templates";
import { RULES } from "../pilot.config";
import { paystackEnabled } from "../payments/paystack.server";

export type JourneyKind =
  | "held"
  | "confirmed"
  | "expired"
  | "cancelled"
  | "refunded"
  | "night_before"
  | "morning"
  | "no_show"
  | "feedback"
  | "rebook"
  | "winback";

/** Marketing kinds respect opt-outs and carry an unsubscribe link. */
const MARKETING: ReadonlySet<JourneyKind> = new Set(["rebook", "winback"]);

const BOOKING_SELECT =
  "id, reference, status, total, seats, channel, created_at, cancel_reason, refund_due, contact_name, contact_email, passenger_user_id, booking_passengers(full_name, seat_no), trips!inner(id, depart_at, booking_cutoff_at, dropoff_point, routes(origin, destination), parks(name, address))";

type Row = Record<string, any>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ------------------------------------------------------------------
// Unsubscribe tokens (HMAC of the address; no table lookup needed)
// ------------------------------------------------------------------

function signingKey(): string | null {
  return process.env.EMAIL_HOOK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

export function unsubscribeToken(email: string): string | null {
  const key = signingKey();
  if (!key) return null;
  return createHmac("sha256", key)
    .update(`unsubscribe:${email.trim().toLowerCase()}`)
    .digest("base64url")
    .slice(0, 32);
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  const want = unsubscribeToken(email);
  if (!want || !token || token.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(token));
}

export function unsubscribeUrl(email: string): string | null {
  const t = unsubscribeToken(email);
  if (!t) return null;
  return `${SITE}/api/public/email/unsubscribe?e=${encodeURIComponent(email)}&t=${t}`;
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

async function recipientsFor(rows: Row[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const needProfile: string[] = [];
  for (const b of rows) {
    if (b.contact_email) out.set(b.id, String(b.contact_email).trim());
    else if (b.passenger_user_id) needProfile.push(b.passenger_user_id);
  }
  if (needProfile.length) {
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("id, email")
      .in("id", [...new Set(needProfile)]);
    const byUser = new Map((data ?? []).map((p: Row) => [p.id, p.email as string | null]));
    for (const b of rows) {
      if (out.has(b.id) || !b.passenger_user_id) continue;
      const e = byUser.get(b.passenger_user_id);
      if (e) out.set(b.id, e.trim());
    }
  }
  return out;
}

function tripInfo(b: Row): TripInfo {
  const t = b.trips ?? {};
  const pax = ((b.booking_passengers ?? []) as Row[]).sort((x, y) => x.seat_no - y.seat_no)[0];
  return {
    passengerName: b.contact_name || pax?.full_name || "",
    reference: b.reference,
    origin: t.routes?.origin ?? "",
    destination: t.routes?.destination ?? "",
    departAt: t.depart_at,
    seats: b.seats ?? [],
    total: b.total ?? 0,
    parkName: t.parks?.name ?? null,
    parkAddress: t.parks?.address ?? null,
    dropoff: t.dropoff_point ?? null,
  };
}

function holdUntil(b: Row): string {
  const end = new Date(b.created_at).getTime() + RULES.holdMinutes * 60_000;
  const cutoff = b.trips?.booking_cutoff_at ? new Date(b.trips.booking_cutoff_at).getTime() : end;
  return new Date(Math.min(end, cutoff)).toISOString();
}

async function optedOut(email: string): Promise<boolean> {
  const { data } = await (supabaseAdmin as any)
    .from("email_optouts")
    .select("email")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  return !!data;
}

function render(kind: JourneyKind, b: Row, email: string) {
  const info = tripInfo(b);
  const payOnline = paystackEnabled();
  switch (kind) {
    case "held":
      return bookingConfirmationEmail({ ...info, paid: false, holdUntil: holdUntil(b), payOnline });
    case "confirmed":
      return bookingConfirmationEmail({ ...info, paid: true });
    case "expired":
      return holdExpiredEmail({ ...info, payOnline });
    case "cancelled":
      return cancelledEmail({
        ...info,
        refundDue: !!b.refund_due,
        byUs: b.cancel_reason === "admin_cancel" || b.cancel_reason === "trip_cancelled",
        tripCancelled: b.cancel_reason === "trip_cancelled",
      });
    case "refunded":
      return refundSentEmail(info);
    case "night_before":
      return nightBeforeEmail(info);
    case "morning":
      return departureReminderEmail(info);
    case "no_show":
      return noShowEmail(info);
    case "feedback":
      return feedbackEmail(info);
    case "rebook":
    case "winback": {
      const url = unsubscribeUrl(email);
      if (!url) return null; // no signing key: never send marketing without a working opt-out
      return kind === "rebook"
        ? rebookEmail({ ...info, unsubscribeUrl: url })
        : winbackEmail({ ...info, unsubscribeUrl: url });
    }
  }
}

/** Claim, render, send. Returns true if an email went out. */
async function deliver(kind: JourneyKind, b: Row, email: string): Promise<boolean> {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  if (MARKETING.has(kind) && (await optedOut(email))) return false;
  const t = render(kind, b, email);
  if (!t) return false;

  const { error: claimErr } = await (supabaseAdmin as any)
    .from("email_log")
    .insert({ booking_id: b.id, kind, email: email.toLowerCase() });
  if (claimErr) {
    if (claimErr.code !== "23505") console.error(`[journey] claim ${kind} failed`, claimErr);
    return false; // 23505: already sent
  }

  const unsub = MARKETING.has(kind) ? unsubscribeUrl(email) : null;
  const res = await sendEmail({
    to: email,
    subject: t.subject,
    html: t.html,
    idempotencyKey: `journey-${kind}-${b.id}`,
    tags: [{ name: "type", value: kind }],
    headers: unsub
      ? { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
      : undefined,
  });
  if (!res.ok) {
    await (supabaseAdmin as any).from("email_log").delete().eq("booking_id", b.id).eq("kind", kind);
    return false;
  }
  return true;
}

// ------------------------------------------------------------------
// Event-driven sends (called right after the status change)
// ------------------------------------------------------------------

/** Best-effort: never throws, so an email problem can't undo a booking change. */
export async function sendBookingEmail(
  kind: JourneyKind,
  by: { id: string } | { reference: string },
): Promise<boolean> {
  try {
    let q = supabaseAdmin.from("bookings").select(BOOKING_SELECT);
    q = "id" in by ? q.eq("id", by.id) : q.eq("reference", by.reference);
    const { data, error } = await q.maybeSingle();
    if (error || !data) return false;
    const b = data as Row;
    if (b.channel === "walk_in" && kind === "held") return false;
    const email = (await recipientsFor([b])).get(b.id);
    if (!email) return false;
    return await deliver(kind, b, email);
  } catch (err) {
    console.error(`[journey] ${kind} failed`, err);
    return false;
  }
}

/**
 * A departure's time changed, or the booking moved to another departure.
 * Not claimed in email_log: it can happen more than once, so the Resend
 * idempotency key includes the new time instead. Never throws.
 */
export async function sendTripChangeEmail(
  bookingId: string,
  change: "time" | "moved",
  previousDepartAt: string,
): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from("bookings")
      .select(BOOKING_SELECT)
      .eq("id", bookingId)
      .maybeSingle();
    if (error || !data) return false;
    const b = data as Row;
    const email = (await recipientsFor([b])).get(b.id);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
    const t = tripChangedEmail({ ...tripInfo(b), change, previousDepartAt });
    const res = await sendEmail({
      to: email,
      subject: t.subject,
      html: t.html,
      idempotencyKey: `change-${change}-${b.id}-${b.trips?.id}-${b.trips?.depart_at}`,
      tags: [{ name: "type", value: `trip_${change}` }],
    });
    return res.ok;
  } catch (err) {
    console.error(`[journey] trip change ${change} failed`, err);
    return false;
  }
}

// ------------------------------------------------------------------
// Scheduled sends (every ~10 minutes)
// ------------------------------------------------------------------

async function pick(build: (q: any) => any, limit = 100): Promise<Row[]> {
  const { data, error } = await build(
    (supabaseAdmin as any).from("bookings").select(BOOKING_SELECT),
  ).limit(limit);
  if (error) {
    console.error("[journey] query failed", error);
    return [];
  }
  return (data ?? []) as Row[];
}

async function alreadySent(ids: string[], kind: JourneyKind): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data } = await (supabaseAdmin as any)
    .from("email_log")
    .select("booking_id")
    .eq("kind", kind)
    .in("booking_id", ids);
  return new Set((data ?? []).map((r: Row) => r.booking_id));
}

/** True if this customer has booked anything after `afterIso`. */
async function bookedSince(b: Row, email: string, afterIso: string): Promise<boolean> {
  const ors = [`contact_email.eq.${email.toLowerCase().replace(/[,()]/g, "")}`];
  if (b.passenger_user_id) ors.push(`passenger_user_id.eq.${b.passenger_user_id}`);
  const { data } = await (supabaseAdmin as any)
    .from("bookings")
    .select("id")
    .neq("id", b.id)
    .gt("created_at", afterIso)
    .or(ors.join(","))
    .limit(1);
  return (data ?? []).length > 0;
}

/** Marketing to this address in the last `days` days? */
async function recentlyMarketed(email: string, days: number): Promise<boolean> {
  const { data } = await (supabaseAdmin as any)
    .from("email_log")
    .select("id")
    .eq("email", email.toLowerCase())
    .in("kind", [...MARKETING])
    .gt("created_at", new Date(Date.now() - days * DAY).toISOString())
    .limit(1);
  return (data ?? []).length > 0;
}

export async function runJourneyScheduler(nowMs = Date.now()) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const now = iso(nowMs);
  // Release unpaid holds first so "expired" sees them.
  await supabaseAdmin.rpc("pilot_expire_reservations", { _hold_minutes: RULES.holdMinutes });

  const stages: Array<{
    kind: JourneyKind;
    rows: Row[];
    check?: (b: Row, e: string) => Promise<boolean>;
  }> = [
    {
      kind: "expired",
      rows: await pick((q) =>
        q
          .eq("status", "cancelled")
          .eq("cancel_reason", "payment_timeout")
          .gt("cancelled_at", iso(nowMs - DAY))
          .gt("trips.depart_at", now),
      ),
    },
    {
      // After the 8pm cut-off, more than 3 hours before departure.
      kind: "night_before",
      rows: await pick((q) =>
        q
          .in("status", ["paid", "checked_in"])
          .lte("trips.booking_cutoff_at", now)
          .gt("trips.depart_at", iso(nowMs + 3 * HOUR))
          .lt("trips.depart_at", iso(nowMs + 16 * HOUR)),
      ),
    },
    {
      kind: "morning",
      rows: await pick((q) =>
        q
          .in("status", ["paid", "checked_in"])
          .gt("trips.depart_at", iso(nowMs + 60 * 60_000))
          .lte("trips.depart_at", iso(nowMs + 150 * 60_000)),
      ),
    },
    {
      // Arrived: about 6 hours after departure.
      kind: "feedback",
      rows: await pick((q) =>
        q
          .in("status", ["boarded", "completed"])
          .lte("trips.depart_at", iso(nowMs - 6 * HOUR))
          .gt("trips.depart_at", iso(nowMs - 2 * DAY)),
      ),
    },
    {
      kind: "rebook",
      rows: await pick((q) =>
        q
          .in("status", ["boarded", "completed"])
          .lte("trips.depart_at", iso(nowMs - 5 * DAY))
          .gt("trips.depart_at", iso(nowMs - 10 * DAY)),
      ),
      check: async (b, e) =>
        !(await bookedSince(b, e, b.created_at)) && !(await recentlyMarketed(e, 7)),
    },
    {
      kind: "winback",
      rows: await pick((q) =>
        q
          .in("status", ["boarded", "completed", "no_show"])
          .lte("trips.depart_at", iso(nowMs - 30 * DAY))
          .gt("trips.depart_at", iso(nowMs - 45 * DAY)),
      ),
      check: async (b, e) =>
        !(await bookedSince(b, e, b.created_at)) && !(await recentlyMarketed(e, 21)),
    },
  ];

  const sent: Record<string, number> = {};
  for (const s of stages) {
    sent[s.kind] = 0;
    const done = await alreadySent(
      s.rows.map((r) => r.id),
      s.kind,
    );
    const todo = s.rows.filter((r) => !done.has(r.id));
    if (!todo.length) continue;
    const emails = await recipientsFor(todo);
    const seen = new Set<string>(); // one marketing email per person per run
    for (const b of todo) {
      const e = emails.get(b.id);
      if (!e) continue;
      if (MARKETING.has(s.kind)) {
        if (seen.has(e.toLowerCase())) continue;
        seen.add(e.toLowerCase());
      }
      if (s.check && !(await s.check(b, e))) continue;
      if (await deliver(s.kind, b, e)) sent[s.kind]++;
    }
  }
  return sent;
}

export async function optOut(email: string) {
  await (supabaseAdmin as any)
    .from("email_optouts")
    .upsert({ email: email.trim().toLowerCase() }, { onConflict: "email" });
}
