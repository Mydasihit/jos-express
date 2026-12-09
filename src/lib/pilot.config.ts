// 30-day pilot settings. Edit these values, then redeploy.
// Safe to import on client and server (nothing here is secret).

export const PILOT = {
  /** Minutes an unpaid online booking holds its seats before release. */
  holdMinutes: 60,

  /** Default fare per seat (naira) used by the departure scheduler. */
  fare: 21500,

  /** Passengers per car (5-seater = 4 passengers + driver). */
  capacity: 4,

  /** Seat cost paid to the park per seat (for the pilot desk margin view). */
  seatCost: 17000,

  /** Empty-seat guarantee reserve for the whole pilot (naira). */
  guaranteeReserve: 150000,

  /** How late a guaranteed departure may leave, shown to customers. */
  departureWindowMinutes: 30,

  /** Bank account customers transfer to. */
  bank: {
    bankName: "UBA",
    accountName: "YARIES DIGITAL LABS",
    accountNumber: "1031839199",
  },

  /** Abuja drop-off point shown on Jos → Abuja departures. */
  abujaDropoff: "Jabi",

  /** WhatsApp line for payment proof and support, international format, digits only. */
  whatsappNumber: "2348064103799",
  supportPhoneDisplay: "0806 410 3799",
} as const;

export const PILOT_CITIES = ["Jos", "Abuja"] as const;

export function pilotBankConfigured() {
  return !Object.values(PILOT.bank).some((v) => v.startsWith("["));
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

/** Seat 1 is beside the driver; the rest are in the back. */
export function seatLabel(seat: number) {
  return seat === 1 ? "Seat 1 (front)" : `Seat ${seat} (back)`;
}
