// Server-only: refresh RULES from the database. Cached briefly so a busy
// server doesn't read the settings row on every request, but an admin's
// change shows up within CACHE_MS everywhere.

import { DEFAULT_RULES, RULES, applyRules, type Rules } from "./pilot.config";

const CACHE_MS = 30_000;
let loadedAt = 0;
let inflight: Promise<Rules> | null = null;

export function clearRulesCache() {
  loadedAt = 0;
}

export async function loadRules(): Promise<Rules> {
  if (Date.now() - loadedAt < CACHE_MS) return RULES;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const sb = supabaseAdmin as any;
      const [{ data: r, error: rErr }, { data: s }] = await Promise.all([
        sb.from("business_rules").select("*").eq("id", 1).maybeSingle(),
        sb.from("site_settings").select("whatsapp, phone_display").eq("id", 1).maybeSingle(),
      ]);
      if (rErr) throw new Error(rErr.message);
      applyRules({
        ...(r
          ? {
              holdMinutes: r.hold_minutes,
              cutoffDaysBefore: r.booking_cutoff_days_before,
              cutoffTime: String(r.booking_cutoff_time).slice(0, 5),
              departureWindowMinutes: r.departure_window_minutes,
              fare: r.default_fare,
              capacity: r.default_capacity,
              bookingFee: r.default_booking_fee,
              scheduleDaysAhead: r.schedule_days_ahead,
              seatCost: r.payout_per_seat,
              guaranteeReserve: r.guarantee_reserve,
              bank: {
                bankName: r.bank_name,
                accountName: r.bank_account_name,
                accountNumber: r.bank_account_number,
              },
            }
          : {}),
        whatsappNumber: s?.whatsapp || DEFAULT_RULES.whatsappNumber,
        supportPhoneDisplay: s?.phone_display || DEFAULT_RULES.supportPhoneDisplay,
      });
      loadedAt = Date.now();
    } catch (err) {
      // Keep serving the last good values (or the defaults) rather than failing pages.
      console.error("[rules] load failed", err);
      loadedAt = Date.now() - CACHE_MS + 5_000; // retry in ~5s
    } finally {
      inflight = null;
    }
    return RULES;
  })();
  return inflight;
}
