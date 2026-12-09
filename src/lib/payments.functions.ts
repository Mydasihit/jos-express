// Payment server functions. All customer payments go through Paystack
// once PAYSTACK_SECRET_KEY and PAYSTACK_PUBLIC_KEY are set. Until then,
// everything here reports "not available" and the app falls back to
// manual bank transfer.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PILOT } from "./pilot.config";

const refSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^JX-[A-Z0-9]{6}$/);

export const paymentOptionsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { paystackEnabled, paystackPublicKey } = await import("./payments/paystack.server");
  return paystackEnabled()
    ? { paystack: true as const, publicKey: paystackPublicKey()! }
    : { paystack: false as const, publicKey: null };
});

function allowedOrigin(origin: string) {
  const app = process.env.PUBLIC_APP_URL?.replace(/\/$/, "") ?? "https://josexpress.online";
  try {
    const u = new URL(origin);
    if (u.origin === app) return u.origin;
    if (["localhost", "127.0.0.1"].includes(u.hostname)) return u.origin;
  } catch {
    // fall through
  }
  return app;
}

export const startPaystackFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ reference: refSchema, origin: z.string().max(200) }).parse(input),
  )
  .handler(async ({ data }) => {
    const ps = await import("./payments/paystack.server");
    if (!ps.paystackEnabled())
      throw new Error("Online payment is not available right now. Please WhatsApp us.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.rpc("pilot_expire_reservations", { _hold_minutes: PILOT.holdMinutes });
    const { data: b, error } = await supabaseAdmin
      .from("bookings")
      .select("reference,status,total,contact_phone,contact_email")
      .eq("reference", data.reference)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!b) throw new Error("Booking not found.");
    if (b.status !== "reserved") {
      throw new Error(
        b.status === "cancelled"
          ? "This hold has expired. Please book again."
          : "This booking is already paid.",
      );
    }
    const callbackUrl = `${allowedOrigin(data.origin)}/booking/${b.reference}?paid=1`;
    // Paystack refuses a reused reference, so a retry after an abandoned
    // attempt gets a -2, -3… suffix. The webhook maps it back.
    for (let attempt = 1; attempt <= 6; attempt++) {
      const reference = attempt === 1 ? b.reference : `${b.reference}-${attempt}`;
      try {
        const init = await ps.initializeTransaction({
          reference,
          bookingReference: b.reference,
          amountKobo: b.total * 100,
          phoneIntl: b.contact_phone ?? "2340000000000",
          email: (b as { contact_email?: string | null }).contact_email ?? null,
          callbackUrl,
        });
        return {
          accessCode: init.access_code,
          authorizationUrl: init.authorization_url,
          reference,
        };
      } catch (e) {
        if (!(e instanceof ps.PaystackError) || !/duplicate/i.test(e.message)) throw e;
        // An earlier attempt with this reference may have succeeded already.
        const prev = await ps.verifyTransaction(reference).catch(() => null);
        if (prev?.status === "success") {
          await ps.processCharge(prev, "verify");
          return { accessCode: null, authorizationUrl: null, reference, alreadyPaid: true };
        }
      }
    }
    throw new Error("Could not start payment. Please try again, or WhatsApp us.");
  });

/** Called when the customer returns from Paystack, in case the webhook is late. */
export const verifyPaystackFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        reference: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^JX-[A-Z0-9]{6}(-\d)?$/),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ps = await import("./payments/paystack.server");
    if (!ps.paystackEnabled()) return { status: "unavailable" as const };
    const tx = await ps.verifyTransaction(data.reference).catch(() => null);
    if (!tx) return { status: "unknown" as const };
    if (tx.status !== "success") return { status: tx.status as string };
    const r = await ps.processCharge(tx, "verify");
    return { status: "success" as const, outcome: r.outcome };
  });
