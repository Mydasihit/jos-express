// Business rules: public read for every page, full read for staff screens,
// and admin editing.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { RULES, publicRules } from "./pilot.config";

async function rolesOf(supabase: any, userId: string): Promise<string[]> {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: { role: string }) => r.role);
}

/** Customer-safe rules for every page (loaded by the root route). */
export const getPublicRulesFn = createServerFn({ method: "GET" }).handler(async () => {
  const { loadRules } = await import("./rules.server");
  await loadRules();
  return publicRules();
});

/** Everything, including payout and reserve figures, for staff screens. */
export const getStaffRulesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    if (!roles.some((r) => ["super_admin", "park_admin", "park_staff"].includes(r)))
      throw new Error("Forbidden");
    const { loadRules } = await import("./rules.server");
    await loadRules();
    return structuredClone(RULES);
  });

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, e.g. 20:00");
const money = (max: number) => z.number().int().min(0).max(max);

export const adminUpdateRulesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        holdMinutes: z.number().int().min(5).max(1440),
        cutoffDaysBefore: z.number().int().min(0).max(7),
        cutoffTime: hhmm,
        departureWindowMinutes: z.number().int().min(0).max(240),
        fare: money(1_000_000),
        capacity: z.number().int().min(1).max(100),
        bookingFee: money(100_000),
        scheduleDaysAhead: z.number().int().min(1).max(90),
        seatCost: money(1_000_000),
        guaranteeReserve: money(100_000_000),
        bank: z.object({
          bankName: z.string().trim().min(2).max(80),
          accountName: z.string().trim().min(2).max(120),
          accountNumber: z
            .string()
            .trim()
            .regex(/^\d{10}$/, "Account number must be 10 digits"),
        }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    if (!roles.includes("super_admin")) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("business_rules")
      .update({
        hold_minutes: data.holdMinutes,
        booking_cutoff_days_before: data.cutoffDaysBefore,
        booking_cutoff_time: data.cutoffTime,
        departure_window_minutes: data.departureWindowMinutes,
        default_fare: data.fare,
        default_capacity: data.capacity,
        default_booking_fee: data.bookingFee,
        schedule_days_ahead: data.scheduleDaysAhead,
        payout_per_seat: data.seatCost,
        guarantee_reserve: data.guaranteeReserve,
        bank_name: data.bank.bankName,
        bank_account_name: data.bank.accountName,
        bank_account_number: data.bank.accountNumber,
      })
      .eq("id", 1);
    if (error) throw new Error(error.message);
    const { clearRulesCache, loadRules } = await import("./rules.server");
    clearRulesCache();
    await loadRules();
    return structuredClone(RULES);
  });
