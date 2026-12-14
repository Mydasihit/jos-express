// pg_cron target: every 5 minutes, look for trips departing in ~2 hours
// and send passengers a push and the driver an email reminder. Idempotent via
// trips.reminder_sent_at.

import { createFileRoute } from "@tanstack/react-router";
import { sendEmail } from "@/lib/email/client";
import { driverDepartureReminderEmail } from "@/lib/email/templates";
import { notifyDepartureReminderPush } from "@/lib/notifications.functions";

export const Route = createFileRoute("/api/public/hooks/departure-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        await (await import("@/lib/rules.server")).loadRules();
        // pg_cron authenticates via the Supabase publishable/anon key in the
        // apikey header — reject anything else.
        const apiKey = request.headers.get("apikey");
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!apiKey || !expected || apiKey !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const now = Date.now();
        const windowStart = new Date(now + 115 * 60 * 1000).toISOString();
        const windowEnd = new Date(now + 125 * 60 * 1000).toISOString();

        const { data: trips, error } = await supabaseAdmin
          .from("trips")
          .select(
            "id, depart_at, capacity, seats_taken, driver_user_id, park_id, routes(origin, destination), parks(name)",
          )
          .gte("depart_at", windowStart)
          .lte("depart_at", windowEnd)
          .in("status", ["scheduled", "boarding"])
          .is("reminder_sent_at", null);
        if (error) {
          console.error("[reminders] query failed", error);
          return new Response(JSON.stringify({ error: error.message }), { status: 500 });
        }

        let sent = 0;
        for (const trip of (trips ?? []) as any[]) {
          const route = trip.routes ?? {};
          const park = trip.parks ?? {};

          // Passenger reminders
          const { data: bookings } = await supabaseAdmin
            .from("bookings")
            .select("id, reference, seats, passenger_user_id, booking_passengers(full_name)")
            .eq("trip_id", trip.id)
            .in("status", ["reserved", "paid", "checked_in"]);

          // Passenger emails now come from /api/public/hooks/email-journey
          // ("morning" kind); this hook only sends the push.
          for (const b of (bookings ?? []) as any[]) {
            if (!b.passenger_user_id) continue;
            void notifyDepartureReminderPush(b.passenger_user_id, {
              reference: b.reference,
              origin: route.origin ?? "",
              destination: route.destination ?? "",
              departAt: trip.depart_at,
            });
          }

          // Driver reminder
          if (trip.driver_user_id) {
            const { data: driverProf } = await supabaseAdmin
              .from("profiles")
              .select("email, full_name")
              .eq("id", trip.driver_user_id)
              .maybeSingle();
            if (driverProf?.email) {
              const t = driverDepartureReminderEmail({
                driverName: driverProf.full_name ?? "",
                origin: route.origin ?? "",
                destination: route.destination ?? "",
                departAt: trip.depart_at,
                seatsTaken: trip.seats_taken ?? 0,
                capacity: trip.capacity ?? 0,
              });
              const r = await sendEmail({
                to: driverProf.email,
                subject: t.subject,
                html: t.html,
                idempotencyKey: `reminder-driver-${trip.id}`,
                tags: [{ name: "type", value: "driver_departure_reminder" }],
              });
              if (r.ok) sent++;
            }
          }

          await supabaseAdmin
            .from("trips")
            .update({ reminder_sent_at: new Date().toISOString() })
            .eq("id", trip.id);
        }

        return Response.json({ ok: true, trips: trips?.length ?? 0, sent });
      },
    },
  },
});
