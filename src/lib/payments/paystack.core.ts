// Paystack logic with no secrets and no I/O: signature checks and the
// charge.success decision. Server code injects the database and alerts.
// Uses Web Crypto so it runs on Cloudflare Workers, Node and Bun alike.

export type ChargeData = {
  id: number | string;
  reference: string;
  amount: number; // kobo
  currency: string;
  status?: string;
  channel?: string;
  fees?: number | null; // kobo
  metadata?: { booking_reference?: string } | string | null;
};

export type RecordOutcome =
  | "paid"
  | "already_paid"
  | "reinstated"
  | "refund_due"
  | "amount_mismatch"
  | "not_found"
  | "not_payable";

export type ChargeOutcome = RecordOutcome | "wrong_currency" | "not_successful" | "duplicate";

export type PaystackDeps = {
  /** pilot_record_payment RPC. Must be idempotent. */
  recordPayment(args: {
    reference: string;
    amountNaira: number;
    method: string;
    providerRef: string;
    feeNaira: number | null;
  }): Promise<RecordOutcome>;
  /** Insert into payment_events; false if this event id was already stored. */
  logEvent(args: {
    id: string;
    reference: string | null;
    amountKobo: number;
    outcome: string;
    payload: unknown;
  }): Promise<boolean>;
  /** Tell the operator something needs a human. */
  alert(subject: string, rows: [string, string][]): Promise<void> | void;
};

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hmacSha512Hex(secret: string, body: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Verify Paystack's x-paystack-signature header against the raw request body. */
export async function verifyPaystackSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
) {
  if (!signature || !secret) return false;
  const expected = await hmacSha512Hex(secret, rawBody);
  return safeEqual(expected, signature.trim().toLowerCase());
}

const REF_RE = /^(JX-[A-Z0-9]{6})(?:-\d+)?$/;

/** Our booking reference for a Paystack transaction (retries add a -n suffix). */
export function bookingRefFor(data: Pick<ChargeData, "reference" | "metadata">): string | null {
  const meta = typeof data.metadata === "object" && data.metadata ? data.metadata : null;
  const fromMeta = meta?.booking_reference?.toUpperCase();
  if (fromMeta && REF_RE.test(fromMeta)) return fromMeta.match(REF_RE)![1];
  const m = String(data.reference ?? "")
    .toUpperCase()
    .match(REF_RE);
  return m ? m[1] : null;
}

export function methodFor(channel?: string) {
  return `paystack_${(channel || "card").toLowerCase()}`;
}

export const nairaToKobo = (naira: number) => Math.round(naira * 100);

/** Handle a verified charge.success (from the webhook or the verify endpoint). */
export async function handleChargeSuccess(
  data: ChargeData,
  deps: PaystackDeps,
  source: "webhook" | "verify",
): Promise<{ outcome: ChargeOutcome; reference: string | null }> {
  const reference = bookingRefFor(data);
  const eventId = `paystack:charge.success:${data.id}`;

  if (data.status && data.status !== "success") {
    return { outcome: "not_successful", reference };
  }

  let outcome: ChargeOutcome;
  if (data.currency !== "NGN") {
    outcome = "wrong_currency";
  } else if (!reference) {
    outcome = "not_found";
  } else if (!Number.isInteger(data.amount) || data.amount % 100 !== 0) {
    outcome = "amount_mismatch";
  } else {
    outcome = await deps.recordPayment({
      reference,
      amountNaira: data.amount / 100,
      method: methodFor(data.channel),
      providerRef: String(data.reference),
      feeNaira: data.fees != null ? Math.round(data.fees / 100) : null,
    });
  }

  const first = await deps.logEvent({
    id: eventId,
    reference,
    amountKobo: data.amount,
    outcome,
    payload: { source, data },
  });
  if (!first) {
    // Same event seen before: the database is already correct; stay quiet.
    return { outcome: "duplicate", reference };
  }

  if (
    ["refund_due", "amount_mismatch", "wrong_currency", "not_found", "not_payable"].includes(
      outcome,
    )
  ) {
    await deps.alert(`Paystack payment needs attention: ${outcome.replace("_", " ")}`, [
      ["Booking", reference ?? "unknown"],
      ["Paystack ref", String(data.reference)],
      ["Amount", `${data.currency} ${(data.amount / 100).toLocaleString("en-NG")}`],
      ["Outcome", outcome],
      ["Seen via", source],
    ]);
  }
  return { outcome, reference };
}
