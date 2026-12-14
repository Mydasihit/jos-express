// Paystack webhook: POST /api/public/paystack/webhook
// Verifies x-paystack-signature (HMAC-SHA512 of the raw body with the secret
// key), then records charge.success idempotently. Always answers 200 to a
// correctly signed event so Paystack stops retrying; failures are logged.

import { createFileRoute } from "@tanstack/react-router";
import { verifyPaystackSignature, type ChargeData } from "@/lib/payments/paystack.core";

export const Route = createFileRoute("/api/public/paystack/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        await (await import("@/lib/rules.server")).loadRules();
        const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
        if (!secret) return new Response("Paystack not configured", { status: 404 });

        const raw = await request.text();
        const ok = await verifyPaystackSignature(
          raw,
          request.headers.get("x-paystack-signature"),
          secret,
        );
        if (!ok) return new Response("Invalid signature", { status: 401 });

        let event: { event?: string; data?: ChargeData };
        try {
          event = JSON.parse(raw);
        } catch {
          return new Response("Bad JSON", { status: 400 });
        }
        if (event.event !== "charge.success" || !event.data) {
          return Response.json({ ok: true, ignored: event.event ?? "unknown" });
        }

        try {
          const { processCharge } = await import("@/lib/payments/paystack.server");
          const r = await processCharge(event.data, "webhook");
          console.log("[paystack] charge.success", r.reference, r.outcome);
          return Response.json({ ok: true, outcome: r.outcome });
        } catch (e) {
          // 500 makes Paystack retry later; handling is idempotent.
          console.error("[paystack] webhook failed", e);
          return new Response("Temporary failure", { status: 500 });
        }
      },
    },
  },
});
