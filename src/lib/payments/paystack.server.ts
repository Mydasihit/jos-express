// Server-only Paystack I/O. Never import from client code: it reads the
// secret key. Route files and *.functions.ts must import it dynamically
// inside handlers.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { notifyAdminBooking, notifyPlatformEvent } from "@/lib/notifications.functions";
import { handleChargeSuccess, type ChargeData, type PaystackDeps } from "./paystack.core";

const API = "https://api.paystack.co";

export function paystackSecret(): string | null {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || null;
}

export function paystackPublicKey(): string | null {
  return process.env.PAYSTACK_PUBLIC_KEY?.trim() || null;
}

/** Paystack is on only when both keys are set. Until then the app falls back to manual bank transfer. */
export function paystackEnabled() {
  return !!(paystackSecret() && paystackPublicKey());
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${paystackSecret()}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const json = (await res.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: T;
  };
  if (!res.ok || !json.status) {
    throw new PaystackError(json.message || `Paystack ${res.status}`, res.status);
  }
  return json.data as T;
}

export class PaystackError extends Error {
  constructor(
    message: string,
    public httpStatus: number,
  ) {
    super(message);
  }
}

export async function initializeTransaction(args: {
  reference: string;
  bookingReference: string;
  amountKobo: number;
  phoneIntl: string;
  /** Customer email from checkout; Paystack sends its receipt there. */
  email?: string | null;
  callbackUrl: string;
}) {
  // Paystack needs an email. Guests who skipped it get a stable placeholder
  // on our own domain; our own emails and the ticket page cover them.
  return call<{ authorization_url: string; access_code: string; reference: string }>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: args.email?.trim() || `${args.phoneIntl}@guest.josexpress.online`,
        amount: args.amountKobo,
        currency: "NGN",
        reference: args.reference,
        callback_url: args.callbackUrl,
        channels: ["card", "bank_transfer", "ussd", "bank"],
        metadata: {
          booking_reference: args.bookingReference,
          phone: args.phoneIntl,
          custom_fields: [
            { display_name: "Booking", variable_name: "booking", value: args.bookingReference },
            { display_name: "Phone", variable_name: "phone", value: args.phoneIntl },
          ],
        },
      }),
    },
  );
}

export async function verifyTransaction(reference: string) {
  return call<ChargeData & { status: string }>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

/** Production wiring for handleChargeSuccess. */
export function paystackDeps(): PaystackDeps {
  return {
    async recordPayment(a) {
      const { data, error } = await supabaseAdmin.rpc("pilot_record_payment", {
        _reference: a.reference,
        _amount_naira: a.amountNaira,
        _method: a.method,
        _provider_ref: a.providerRef,
        _fee_naira: a.feeNaira ?? undefined,
      });
      if (error) throw new Error(error.message);
      if (data === "paid" || data === "reinstated") {
        // "You're booked" email; idempotent, so a repeated webhook sends nothing.
        const { sendBookingEmail } = await import("@/lib/email/journey.server");
        await sendBookingEmail("confirmed", { reference: a.reference });
        await notifyAdminBooking("paid", { reference: a.reference });
      }
      return data as Awaited<ReturnType<PaystackDeps["recordPayment"]>>;
    },
    async logEvent(e) {
      const { error } = await supabaseAdmin.from("payment_events").insert({
        id: e.id,
        provider: "paystack",
        booking_reference: e.reference,
        amount_kobo: e.amountKobo,
        outcome: e.outcome,
        payload: e.payload as never,
      });
      if (!error) return true;
      if (error.code === "23505") return false; // already seen
      throw new Error(error.message);
    },
    async alert(subject, rows) {
      await notifyPlatformEvent("payment_attention", subject, rows);
    },
  };
}

export async function processCharge(data: ChargeData, source: "webhook" | "verify") {
  return handleChargeSuccess(data, paystackDeps(), source);
}
