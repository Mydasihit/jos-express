// Super-admin: search every booking, and ask Paystack about an unpaid one.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SeatLayout } from "./pilot.config";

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

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const adminBookingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        q: z.string().max(80).optional(),
        status: z
          .enum([
            "reserved",
            "paid",
            "checked_in",
            "boarded",
            "completed",
            "no_show",
            "cancelled",
            "refunded",
            "refund_due",
          ])
          .optional(),
        routeId: z.string().uuid().optional(),
        from: day.optional(),
        to: day.optional(),
        limit: z.number().int().min(1).max(500).default(50),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { queryBookings } = await import("./bookings-admin.server");
    const [{ total, rows }, routes] = await Promise.all([
      queryBookings(sb, data),
      sb.from("routes").select("id, origin, destination").order("origin"),
    ]);
    return {
      total,
      routes: (routes.data ?? []) as Array<{ id: string; origin: string; destination: string }>,
      bookings: rows.map((b: any) => ({
        id: b.id as string,
        reference: b.reference as string,
        status: b.status as string,
        seats: (b.seats ?? []) as number[],
        total: b.total as number,
        contact_name: b.contact_name as string | null,
        contact_phone: b.contact_phone as string | null,
        contact_email: b.contact_email as string | null,
        refund_due: !!b.refund_due,
        cancel_reason: b.cancel_reason as string | null,
        payment_method: b.payment_method as string | null,
        paid_at: b.paid_at as string | null,
        created_at: b.created_at as string,
        passengers: (b.booking_passengers ?? []).sort(
          (x: any, y: any) => x.seat_no - y.seat_no,
        ) as Array<{ id: string; full_name: string; phone: string | null; seat_no: number }>,
        trip: {
          id: b.trips.id as string,
          route_id: b.trips.route_id as string,
          depart_at: b.trips.depart_at as string,
          capacity: b.trips.capacity as number,
          from: (b.trips.routes?.origin ?? "") as string,
          to: (b.trips.routes?.destination ?? "") as string,
        },
        layout: (b.trips.vehicles
          ? { front: b.trips.vehicles.front_seats, perRow: b.trips.vehicles.seats_per_row }
          : null) as SeatLayout | null,
      })),
    };
  });

/** Ask Paystack about every payment attempt for a booking and record a success. */
export const adminCheckPaymentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ reference: z.string().regex(/^JX-[A-Z0-9]{6}$/) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const ps = await import("./payments/paystack.server");
    if (!ps.paystackEnabled()) throw new Error("Paystack isn't set up on this server.");
    let last = "";
    // Retries use JX-XXXXXX-2 … -6 (see startPaystackFn).
    for (let attempt = 1; attempt <= 6; attempt++) {
      const reference = attempt === 1 ? data.reference : `${data.reference}-${attempt}`;
      let tx;
      try {
        tx = await ps.verifyTransaction(reference);
      } catch (e) {
        // Paystack answers 400/404 for a reference it has never seen.
        if (e instanceof ps.PaystackError && [400, 404].includes(e.httpStatus)) break;
        throw new Error("Couldn't reach Paystack. Please try again.");
      }
      if (tx.status === "success") {
        const r = await ps.processCharge(tx, "verify");
        return { paid: true, message: `recorded (${r.outcome.replace(/_/g, " ")}).` };
      }
      last = tx.status;
    }
    return {
      paid: false,
      message: last
        ? `Not paid. Paystack says the last attempt is "${last}".`
        : "Not paid. Paystack has no payment attempt for this booking.",
    };
  });
