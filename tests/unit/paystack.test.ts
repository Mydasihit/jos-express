import { describe, it, expect, vi } from "vitest";
import { createHmac } from "node:crypto";
import {
  verifyPaystackSignature,
  handleChargeSuccess,
  bookingRefFor,
  type ChargeData,
  type PaystackDeps,
  type RecordOutcome,
} from "../../src/lib/payments/paystack.core";

const SECRET = "sk_test_unit_only";

describe("verifyPaystackSignature", () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "JX-ABC234" } });
  const good = createHmac("sha512", SECRET).update(body).digest("hex");

  it("accepts the correct HMAC-SHA512 signature", async () => {
    expect(await verifyPaystackSignature(body, good, SECRET)).toBe(true);
  });
  it("rejects a tampered body", async () => {
    expect(await verifyPaystackSignature(body.replace("ABC", "XYZ"), good, SECRET)).toBe(false);
  });
  it("rejects a wrong secret, missing header or empty secret", async () => {
    expect(await verifyPaystackSignature(body, good, "sk_test_other")).toBe(false);
    expect(await verifyPaystackSignature(body, null, SECRET)).toBe(false);
    expect(await verifyPaystackSignature(body, good, "")).toBe(false);
  });
});

/** In-memory stand-in for the database, mirroring pilot_record_payment. */
function fakeDb(initial: {
  status: string;
  total: number;
  cancel_reason?: string;
  seatsFree?: boolean;
}) {
  const booking = { ...initial, refund_due: false };
  const events = new Set<string>();
  const alerts: string[] = [];
  const deps: PaystackDeps = {
    recordPayment: vi.fn(async ({ amountNaira }): Promise<RecordOutcome> => {
      if (["paid", "boarded", "no_show"].includes(booking.status)) return "already_paid";
      if (amountNaira !== booking.total) return "amount_mismatch";
      if (booking.status === "reserved") {
        booking.status = "paid";
        return "paid";
      }
      if (booking.status === "cancelled" && booking.cancel_reason === "payment_timeout") {
        if (initial.seatsFree) {
          booking.status = "paid";
          return "reinstated";
        }
        booking.refund_due = true;
        return "refund_due";
      }
      return "not_payable";
    }),
    logEvent: vi.fn(async ({ id }) => {
      if (events.has(id)) return false;
      events.add(id);
      return true;
    }),
    alert: vi.fn((subject: string) => {
      alerts.push(subject);
    }),
  };
  return { booking, deps, alerts };
}

const charge = (over: Partial<ChargeData> = {}): ChargeData => ({
  id: 9001,
  reference: "JX-ABC234",
  amount: 2_150_000, // ₦21,500 in kobo
  currency: "NGN",
  status: "success",
  channel: "card",
  fees: 42_250,
  metadata: { booking_reference: "JX-ABC234" },
  ...over,
});

describe("handleChargeSuccess", () => {
  it("marks a held booking paid, with method and fee", async () => {
    const { booking, deps } = fakeDb({ status: "reserved", total: 21500 });
    const r = await handleChargeSuccess(charge(), deps, "webhook");
    expect(r.outcome).toBe("paid");
    expect(booking.status).toBe("paid");
    expect(deps.recordPayment).toHaveBeenCalledWith(
      expect.objectContaining({ method: "paystack_card", feeNaira: 423, amountNaira: 21500 }),
    );
  });

  it("is idempotent: the same event twice changes nothing and alerts nobody", async () => {
    const { booking, deps, alerts } = fakeDb({ status: "reserved", total: 21500 });
    await handleChargeSuccess(charge(), deps, "webhook");
    const again = await handleChargeSuccess(charge(), deps, "webhook");
    expect(again.outcome).toBe("duplicate");
    expect(booking.status).toBe("paid");
    expect(alerts).toHaveLength(0);
  });

  it("webhook then verify-on-return for the same charge is also a no-op", async () => {
    const { deps } = fakeDb({ status: "reserved", total: 21500 });
    await handleChargeSuccess(charge(), deps, "verify");
    expect((await handleChargeSuccess(charge(), deps, "webhook")).outcome).toBe("duplicate");
  });

  it("rejects a wrong amount and alerts the admin", async () => {
    const { booking, deps, alerts } = fakeDb({ status: "reserved", total: 21500 });
    const r = await handleChargeSuccess(charge({ amount: 100_00 }), deps, "webhook");
    expect(r.outcome).toBe("amount_mismatch");
    expect(booking.status).toBe("reserved");
    expect(alerts).toHaveLength(1);
  });

  it("rejects a non-naira currency without touching the booking", async () => {
    const { deps } = fakeDb({ status: "reserved", total: 21500 });
    const r = await handleChargeSuccess(charge({ currency: "USD" }), deps, "webhook");
    expect(r.outcome).toBe("wrong_currency");
    expect(deps.recordPayment).not.toHaveBeenCalled();
  });

  it("late payment, seats still free: reinstates the booking", async () => {
    const { booking, deps, alerts } = fakeDb({
      status: "cancelled",
      cancel_reason: "payment_timeout",
      total: 21500,
      seatsFree: true,
    });
    expect((await handleChargeSuccess(charge(), deps, "webhook")).outcome).toBe("reinstated");
    expect(booking.status).toBe("paid");
    expect(alerts).toHaveLength(0);
  });

  it("late payment, seats resold: flags refund due and alerts the admin", async () => {
    const { booking, deps, alerts } = fakeDb({
      status: "cancelled",
      cancel_reason: "payment_timeout",
      total: 21500,
      seatsFree: false,
    });
    expect((await handleChargeSuccess(charge(), deps, "webhook")).outcome).toBe("refund_due");
    expect(booking.refund_due).toBe(true);
    expect(alerts[0]).toMatch(/refund due/);
  });
});

describe("bookingRefFor", () => {
  it("reads metadata first, then the reference, ignoring retry suffixes", () => {
    expect(bookingRefFor({ reference: "x", metadata: { booking_reference: "jx-abc234" } })).toBe(
      "JX-ABC234",
    );
    expect(bookingRefFor({ reference: "JX-ABC234-2", metadata: null })).toBe("JX-ABC234");
    expect(bookingRefFor({ reference: "random", metadata: "" })).toBeNull();
  });
});
