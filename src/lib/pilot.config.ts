// Business rules. The live values are stored in the business_rules and
// site_settings tables and edited in Admin → Settings. RULES starts with
// these defaults; the server refreshes it from the database (rules.server.ts)
// and the root page hands the public part to the browser (applyRules), so
// both sides read the same values. Safe to import anywhere.

export type Rules = {
  /** Minutes an unpaid online booking holds its seats before release. */
  holdMinutes: number;
  /** Booking (and free cancellation) closes this many days before departure… */
  cutoffDaysBefore: number;
  /** …at this Lagos time, "HH:MM". 1 day + "20:00" = 8pm the night before. */
  cutoffTime: string;
  /** How late a guaranteed departure may leave, shown to customers. */
  departureWindowMinutes: number;
  /** Defaults for new routes and departures. */
  fare: number;
  capacity: number;
  bookingFee: number;
  /** Days of departures the timetable keeps open ahead. */
  scheduleDaysAhead: number;
  /** Bank account customers transfer to. */
  bank: { bankName: string; accountName: string; accountNumber: string };
  /** Fallback drop-off when a trip has none. */
  abujaDropoff: string;
  /** WhatsApp line, international format, digits only. */
  whatsappNumber: string;
  supportPhoneDisplay: string;
  /** Internal (never sent to the browser for customers). */
  seatCost: number;
  guaranteeReserve: number;
};

export const DEFAULT_RULES: Rules = {
  holdMinutes: 60,
  cutoffDaysBefore: 1,
  cutoffTime: "20:00",
  departureWindowMinutes: 30,
  fare: 21500,
  capacity: 4,
  bookingFee: 500,
  scheduleDaysAhead: 14,
  bank: { bankName: "UBA", accountName: "YARIES DIGITAL LABS", accountNumber: "1031839199" },
  abujaDropoff: "Jabi",
  whatsappNumber: "2348064103799",
  supportPhoneDisplay: "0806 410 3799",
  seatCost: 17000,
  guaranteeReserve: 150000,
};

/** The live rules. Mutated in place by applyRules; read at render/send time. */
export const RULES: Rules = structuredClone(DEFAULT_RULES);

export type PublicRules = Omit<Rules, "seatCost" | "guaranteeReserve">;

export function applyRules(next: Partial<Rules> | null | undefined) {
  if (!next) return;
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null) continue;
    (RULES as Record<string, unknown>)[k] = k === "bank" ? { ...RULES.bank, ...(v as object) } : v;
  }
}

export function publicRules(r: Rules = RULES): PublicRules {
  const { seatCost: _s, guaranteeReserve: _g, ...rest } = r;
  return structuredClone(rest);
}

export function bankConfigured() {
  return !Object.values(RULES.bank).some((v) => !v || v.startsWith("["));
}

/** "8pm", "7:30am" from "20:00", "07:30". */
export function clockLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")}${ap}` : `${h12}${ap}`;
}

/** "8pm the night before", "7am on the day", "6pm two days before". */
export function cutoffLabel(r: Pick<Rules, "cutoffDaysBefore" | "cutoffTime"> = RULES) {
  const t = clockLabel(r.cutoffTime);
  if (r.cutoffDaysBefore === 0) return `${t} on the day`;
  if (r.cutoffDaysBefore === 1) return `${t} the night before`;
  const words = ["", "one", "two", "three", "four", "five", "six", "seven"];
  return `${t} ${words[r.cutoffDaysBefore] ?? r.cutoffDaysBefore} days before`;
}
/** Lagos is UTC+1 all year (no daylight saving). */
export const LAGOS_OFFSET = "+01:00";

export function lagosDayBounds(date: string) {
  return {
    start: new Date(`${date}T00:00:00${LAGOS_OFFSET}`).toISOString(),
    end: new Date(`${date}T23:59:59.999${LAGOS_OFFSET}`).toISOString(),
  };
}

export function lagosToday() {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const lagosFmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", ...opts });

export function fmtLagosTime(iso: string | null | undefined) {
  if (!iso) return "";
  return lagosFmt({ hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
}

export function fmtLagosDay(iso: string | null | undefined) {
  if (!iso) return "";
  return lagosFmt({ weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
}

export function fmtLagosDateTime(iso: string | null | undefined) {
  if (!iso) return "";
  return `${fmtLagosDay(iso)}, ${fmtLagosTime(iso)}`;
}

/**
 * Normalise a Nigerian mobile number to 234XXXXXXXXXX (13 digits).
 * Accepts 0803…, +234 803…, 234803… and 803… with any spacing.
 * Mobile numbers start 7, 8 or 9 after the country code.
 */
export function toIntlPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("234")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^[789]\d{9}$/.test(d) ? "234" + d : null;
}

export function displayPhone(raw: string | null | undefined) {
  const i = toIntlPhone(raw);
  if (!i) return raw ?? "";
  const local = "0" + i.slice(3);
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

export function maskPhone(raw: string | null | undefined) {
  const i = toIntlPhone(raw);
  if (!i) return "";
  const local = "0" + i.slice(3);
  return `${local.slice(0, 4)} ••• ${local.slice(-4)}`;
}

export function waLink(intlNumber: string | null, text: string) {
  const base = intlNumber ? `https://wa.me/${intlNumber}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** Seats beside the driver, then rows of seats_per_row behind. */
export type SeatLayout = { front: number; perRow: number };

/** Layout when a departure has no vehicle: the 5-seater car, else rows of 4. */
export function defaultLayout(capacity: number): SeatLayout {
  return capacity <= 5 ? { front: 1, perRow: Math.max(1, capacity - 1) } : { front: 1, perRow: 4 };
}

/** Seat numbers grouped as the vehicle is laid out, front first. */
export function seatRows(capacity: number, layout: SeatLayout = defaultLayout(capacity)) {
  const front = Array.from({ length: Math.min(layout.front, capacity) }, (_, i) => i + 1);
  const rows: number[][] = [];
  for (let n = front.length + 1; n <= capacity; n += layout.perRow)
    rows.push(Array.from({ length: Math.min(layout.perRow, capacity - n + 1) }, (_, i) => n + i));
  return { front, rows };
}

/** "Seat 1 (front)", "Seat 3 (back)" in a car, "Seat 7 (row 2)" in a bus. */
export function seatLabel(seat: number, layout?: SeatLayout | null, capacity?: number) {
  const l = layout ?? defaultLayout(capacity ?? 4);
  if (seat <= l.front) return `Seat ${seat} (front)`;
  const row = Math.ceil((seat - l.front) / l.perRow);
  const rowsTotal = capacity ? Math.ceil((capacity - l.front) / l.perRow) : null;
  if (rowsTotal === 1 || (!layout && !capacity)) return `Seat ${seat} (back)`;
  return `Seat ${seat} (row ${row})`;
}
