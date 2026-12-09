// Branded HTML email templates for Jos Express. Zero-dependency string
// builders — tables and inline styles keep them rendering the same way in
// every mail client (Gmail, Outlook, Apple Mail).

import { PILOT, fmtLagosDateTime, fmtLagosTime } from "../pilot.config";

const BRAND = "#0F766E"; // teal-700, matches the app primary
const BRAND_DARK = "#134E4A";
const BG = "#F8FAFC";
const TEXT = "#0F172A";
const MUTED = "#64748B";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(n: number): string {
  return "\u20A6" + Math.round(n).toLocaleString("en-NG");
}

// Always Lagos time: the server runs in UTC, which would show 9:00am as 8:00am.
function fmtWhen(iso: string): string {
  try {
    return fmtLagosDateTime(iso) || iso;
  } catch {
    return iso;
  }
}

function shell(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:${TEXT};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,0.08);">
        <tr><td style="background:${BRAND};padding:20px 28px;">
          <div style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-0.01em;">Jos Express</div>
          <div style="color:rgba(255,255,255,0.85);font-size:12px;margin-top:2px;">Book. Board. Travel.</div>
        </td></tr>
        <tr><td style="padding:28px;">${bodyHtml}</td></tr>
        <tr><td style="padding:20px 28px;background:#F1F5F9;color:${MUTED};font-size:12px;line-height:1.5;">
          You're receiving this email because you use Jos Express.<br/>
          Questions? Reply to this email or visit <a href="https://josexpress.online" style="color:${BRAND_DARK};text-decoration:none;">josexpress.online</a>.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function button(href: string, label: string): string {
  return `<div style="margin:20px 0;"><a href="${esc(href)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;font-size:14px;">${esc(label)}</a></div>`;
}

function kv(rows: Array<[string, string]>): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;margin:16px 0;">${rows
    .map(
      ([k, v], i) =>
        `<tr style="${i > 0 ? `border-top:1px solid #E2E8F0;` : ""}"><td style="padding:10px 14px;color:${MUTED};font-size:13px;width:40%;">${esc(k)}</td><td style="padding:10px 14px;font-size:14px;font-weight:600;">${esc(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

// ---------- Passenger-facing ----------

export function welcomeEmail(input: { name: string }) {
  const html = shell(
    "Welcome to Jos Express",
    `<h1 style="margin:0 0 12px;font-size:22px;">Welcome${input.name ? ", " + esc(input.name) : ""} \u{1F44B}</h1>
     <p style="margin:0 0 12px;font-size:15px;line-height:1.55;">Your Jos Express account is ready. You can now search interstate trips, reserve seats, and send waybills across our network.</p>
     <ul style="padding-left:18px;font-size:14px;line-height:1.7;color:${TEXT};">
       <li>Pick your seat online and pay by bank transfer.</li>
       <li>One guaranteed 9:00am car from Jos to Abuja every day.</li>
       <li>Free cancellation until 8pm the night before.</li>
     </ul>
     ${button("https://josexpress.online", "Find a trip")}
     <p style="margin:16px 0 0;color:${MUTED};font-size:13px;">Safe travels,<br/>The Jos Express team</p>`,
  );
  return { subject: "Welcome to Jos Express", html };
}

export function bookingConfirmationEmail(input: {
  passengerName: string;
  reference: string;
  origin: string;
  destination: string;
  departAt: string;
  seats: number[];
  total: number;
  parkName?: string | null;
  /** False for an unpaid hold: the email asks for the bank transfer. */
  paid: boolean;
  /** When an unpaid hold is released. */
  holdUntil?: string | null;
}) {
  const name = input.passengerName ? ", " + esc(input.passengerName) : "";
  const ticketUrl = `https://josexpress.online/booking/${encodeURIComponent(input.reference)}`;
  const intro = input.paid
    ? `<h1 style="margin:0 0 12px;font-size:22px;">You're booked${name}</h1>
     <p style="margin:0 0 4px;font-size:15px;">Your payment is in and your seat is confirmed.</p>`
    : `<h1 style="margin:0 0 12px;font-size:22px;">Your seat is held${name}</h1>
     <p style="margin:0 0 4px;font-size:15px;line-height:1.55;"><strong>Transfer ${esc(money(input.total))} to confirm it.</strong> We hold your seat for ${PILOT.holdMinutes} minutes${input.holdUntil ? ` (until ${esc(fmtLagosTime(input.holdUntil))})` : ""}; unpaid seats are released automatically.</p>
     ${kv([
       ["Bank", PILOT.bank.bankName],
       ["Account name", PILOT.bank.accountName],
       ["Account no.", PILOT.bank.accountNumber],
       ["Narration", input.reference],
     ])}
     <p style="margin:0 0 4px;font-size:14px;">Then send your receipt on WhatsApp to ${esc(PILOT.supportPhoneDisplay)}.</p>`;
  const html = shell(
    input.paid ? "Booking confirmed" : "Seat held: pay to confirm",
    `${intro}
     <div style="margin:16px 0;padding:14px 16px;background:${BG};border-radius:8px;text-align:center;">
       <div style="color:${MUTED};font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Booking reference</div>
       <div style="font-size:26px;font-weight:800;letter-spacing:0.05em;color:${BRAND_DARK};margin-top:4px;">${esc(input.reference)}</div>
     </div>
     ${kv([
       ["Route", `${input.origin} \u2192 ${input.destination}`],
       ["Departure", fmtWhen(input.departAt)],
       ["Seat(s)", input.seats.join(", ")],
       ["Park", input.parkName ?? "As shown at booking"],
       [input.paid ? "Total paid" : "Total to transfer", money(input.total)],
     ])}
     ${button(ticketUrl, "View my ticket")}
     <p style="margin:12px 0 0;color:${MUTED};font-size:13px;line-height:1.5;">Arrive at the park 15 minutes early. Free cancellation until 8pm the night before; after that, or if you miss the car, the fare is not refundable.</p>`,
  );
  const subject = input.paid
    ? `Booking confirmed \u2014 ${input.reference}`
    : `Seat held: transfer ${money(input.total)} to confirm \u2014 ${input.reference}`;
  return { subject, html };
}

export function departureReminderEmail(input: {
  passengerName: string;
  reference: string;
  origin: string;
  destination: string;
  departAt: string;
  parkName?: string | null;
  seats: number[];
}) {
  const html = shell(
    "Departure in 2 hours",
    `<h1 style="margin:0 0 12px;font-size:22px;">Your trip leaves in ~2 hours</h1>
     <p style="margin:0 0 8px;font-size:15px;">Hi${input.passengerName ? " " + esc(input.passengerName) : ""}, this is a quick reminder to head to the park.</p>
     ${kv([
       ["Route", `${input.origin} \u2192 ${input.destination}`],
       ["Departure", fmtWhen(input.departAt)],
       ["Reference", input.reference],
       ["Seat(s)", input.seats.join(", ")],
       ["Park", input.parkName ?? "As shown at booking"],
     ])}
     <p style="margin:12px 0 0;color:${MUTED};font-size:13px;">Arrive 30 minutes early with cash for the fare, plus a valid ID.</p>`,
  );
  return {
    subject: `Reminder: your trip to ${input.destination} leaves at ${fmtWhen(input.departAt)}`,
    html,
  };
}

// ---------- Driver-facing ----------

export function driverNewPassengerEmail(input: {
  driverName: string;
  passengerName: string;
  seats: number[];
  origin: string;
  destination: string;
  departAt: string;
  reference: string;
  seatsRemaining: number;
}) {
  const html = shell(
    "New passenger on your trip",
    `<h1 style="margin:0 0 12px;font-size:22px;">New passenger booked</h1>
     <p style="margin:0 0 8px;font-size:15px;">${esc(input.passengerName)} reserved seat${input.seats.length > 1 ? "s" : ""} ${esc(input.seats.join(", "))} on your ${esc(input.origin)} \u2192 ${esc(input.destination)} trip.</p>
     ${kv([
       ["Departure", fmtWhen(input.departAt)],
       ["Reference", input.reference],
       ["Seats remaining", String(input.seatsRemaining)],
     ])}
     ${button("https://josexpress.online/driver/trips", "Open my trips")}`,
  );
  return { subject: `New passenger \u2014 ${input.reference}`, html };
}

export function driverDepartureReminderEmail(input: {
  driverName: string;
  origin: string;
  destination: string;
  departAt: string;
  seatsTaken: number;
  capacity: number;
}) {
  const html = shell(
    "Trip departs in 2 hours",
    `<h1 style="margin:0 0 12px;font-size:22px;">Your trip leaves in ~2 hours</h1>
     <p style="margin:0 0 8px;font-size:15px;">Please be at the park with the vehicle ready for boarding.</p>
     ${kv([
       ["Route", `${input.origin} \u2192 ${input.destination}`],
       ["Departure", fmtWhen(input.departAt)],
       ["Manifest", `${input.seatsTaken}/${input.capacity} seats booked`],
     ])}
     ${button("https://josexpress.online/driver/trips", "Open manifest")}`,
  );
  return { subject: `Departure reminder \u2014 ${input.origin} to ${input.destination}`, html };
}

// ---------- Waybill ----------

export function waybillCreatedEmail(input: {
  senderName: string;
  code: string;
  fromCity: string;
  toCity: string;
  receiverName: string;
  weightKg: number;
  fee: number;
}) {
  const html = shell(
    "Waybill registered",
    `<h1 style="margin:0 0 12px;font-size:22px;">Waybill registered</h1>
     <p style="margin:0 0 8px;font-size:15px;">Hi${input.senderName ? " " + esc(input.senderName) : ""}, we've registered your parcel for delivery.</p>
     <div style="margin:16px 0;padding:14px 16px;background:${BG};border-radius:8px;text-align:center;">
       <div style="color:${MUTED};font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Tracking code</div>
       <div style="font-size:22px;font-weight:800;letter-spacing:0.08em;color:${BRAND_DARK};margin-top:4px;">${esc(input.code)}</div>
     </div>
     ${kv([
       ["From", input.fromCity],
       ["To", input.toCity],
       ["Receiver", input.receiverName],
       ["Weight", `${input.weightKg} kg`],
       ["Fee", money(input.fee)],
     ])}
     ${button(`https://josexpress.online/waybill/${input.code}`, "Track waybill")}`,
  );
  return { subject: `Waybill ${input.code} registered`, html };
}

const WAYBILL_STATUS_LABELS: Record<string, string> = {
  registered: "registered",
  picked_up: "picked up",
  in_transit: "in transit",
  delivered: "delivered",
};

export function waybillStatusEmail(input: {
  recipientName: string;
  code: string;
  status: string;
  fromCity: string;
  toCity: string;
  note?: string | null;
}) {
  const label = WAYBILL_STATUS_LABELS[input.status] ?? input.status;
  const html = shell(
    `Waybill ${label}`,
    `<h1 style="margin:0 0 12px;font-size:22px;">Waybill ${esc(label)}</h1>
     <p style="margin:0 0 8px;font-size:15px;">Update on parcel <strong>${esc(input.code)}</strong> (${esc(input.fromCity)} \u2192 ${esc(input.toCity)}).</p>
     ${input.note ? `<p style="margin:0 0 12px;padding:10px 12px;background:${BG};border-radius:8px;font-size:14px;color:${TEXT};">${esc(input.note)}</p>` : ""}
     ${button(`https://josexpress.online/waybill/${input.code}`, "Track waybill")}`,
  );
  return { subject: `Waybill ${input.code}: ${label}`, html };
}

// ---------- Admin alerts ----------

export function adminAlertEmail(input: {
  event: string;
  summary: string;
  fields?: Array<[string, string]>;
}) {
  const html = shell(
    `[Alert] ${input.event}`,
    `<div style="display:inline-block;padding:4px 10px;background:${BRAND};color:#fff;border-radius:999px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:12px;">${esc(input.event)}</div>
     <h1 style="margin:0 0 12px;font-size:20px;">${esc(input.summary)}</h1>
     ${input.fields && input.fields.length ? kv(input.fields) : ""}
     <p style="margin:12px 0 0;color:${MUTED};font-size:13px;">Sent by Jos Express platform monitoring.</p>`,
  );
  return { subject: `[Jos Express] ${input.event}: ${input.summary}`, html };
}
