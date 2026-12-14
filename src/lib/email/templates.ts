// Branded HTML email templates for Jos Express. Zero-dependency string
// builders — tables and inline styles keep them rendering the same way in
// every mail client (Gmail, Outlook, Apple Mail).

import { RULES, cutoffLabel, fmtLagosDateTime, fmtLagosDay, fmtLagosTime } from "../pilot.config";

// Brand: deep navy + signal red, from the logo and the app theme.
export const NAVY = "#1B2E5F";
export const RED = "#D81F2A";
const BRAND = NAVY;
const BRAND_DARK = NAVY;
export const BG = "#F4F6FA";
export const TEXT = "#0F172A";
export const MUTED = "#5B6478";
export const SITE = "https://josexpress.online";
const LOGO = `${SITE}/email/logo.jpg`;

export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function money(n: number): string {
  return "₦" + Math.round(n).toLocaleString("en-NG");
}

// Always Lagos time: the server runs in UTC, which would show 9:00am as 8:00am.
export function fmtWhen(iso: string): string {
  try {
    return fmtLagosDateTime(iso) || iso;
  } catch {
    return iso;
  }
}

export type ShellOptions = {
  /** Inbox preview line shown after the subject. */
  preheader?: string;
  /** Marketing emails only: link that stops them. */
  unsubscribeUrl?: string;
};

export function shell(title: string, bodyHtml: string, opts: ShellOptions = {}): string {
  const pre = opts.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(opts.preheader)}</div>`
    : "";
  const unsub = opts.unsubscribeUrl
    ? `<br/>Don't want these trip ideas? <a href="${esc(opts.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline;">Unsubscribe</a>. You'll still get emails about your bookings.`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light" />
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:${TEXT};">
  ${pre}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,0.08);">
        <tr><td align="center" style="padding:20px 28px 14px;background:#ffffff;">
          <a href="${SITE}" style="text-decoration:none;"><img src="${LOGO}" width="150" height="84" alt="Jos Express" style="display:block;border:0;width:150px;height:auto;" /></a>
        </td></tr>
        <tr><td style="height:4px;line-height:4px;font-size:0;background:${NAVY};border-bottom:3px solid ${RED};">&nbsp;</td></tr>
        <tr><td style="padding:28px 28px 24px;font-size:15px;line-height:1.6;">${bodyHtml}</td></tr>
        <tr><td style="padding:18px 28px;background:${NAVY};color:rgba(255,255,255,0.78);font-size:12px;line-height:1.6;">
          <strong style="color:#ffffff;">Jos Express</strong> &middot; Book. Board. Travel.<br/>
          Questions? Just reply, or WhatsApp ${esc(RULES.supportPhoneDisplay)}.<br/>
          <a href="${SITE}" style="color:#ffffff;text-decoration:none;">josexpress.online</a>${unsub}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0;"><tr><td style="background:${RED};border-radius:8px;"><a href="${esc(href)}" style="display:inline-block;color:#ffffff;text-decoration:none;padding:12px 22px;font-weight:700;font-size:15px;">${esc(label)}</a></td></tr></table>`;
}

export function kv(rows: Array<[string, string]>): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:8px;border-collapse:separate;margin:16px 0;">${rows
    .map(
      ([k, v], i) =>
        `<tr><td style="padding:10px 14px;color:${MUTED};font-size:13px;width:40%;${i > 0 ? "border-top:1px solid #E2E8F0;" : ""}">${esc(k)}</td><td style="padding:10px 14px;font-size:14px;font-weight:600;${i > 0 ? "border-top:1px solid #E2E8F0;" : ""}">${esc(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

/** Big booking reference, the thing people show at the park. */
export function refBlock(reference: string): string {
  return `<div style="margin:18px 0;padding:14px 16px;background:${BG};border-left:4px solid ${RED};border-radius:6px;">
       <div style="color:${MUTED};font-size:12px;text-transform:uppercase;letter-spacing:0.06em;">Booking reference</div>
       <div style="font-size:24px;font-weight:800;letter-spacing:0.05em;color:${NAVY};margin-top:2px;">${esc(reference)}</div>
     </div>`;
}

export function p(html: string): string {
  return `<p style="margin:0 0 14px;">${html}</p>`;
}

export function hi(name?: string | null): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return p(`Hi${first ? " " + esc(first) : ""},`);
}

/** Every customer email signs off as Mark. */
export function signoff(): string {
  return `<p style="margin:22px 0 0;">Mark<br/><span style="color:${MUTED};font-size:13px;">Jos Express</span></p>`;
}

// ---------- Passenger-facing ----------
// Voice: Mark, writing to one person. Short sentences, no jargon, no
// exclamation spam. Say what happened, what to do next, sign off.

export type TripInfo = {
  passengerName: string;
  reference: string;
  origin: string;
  destination: string;
  departAt: string;
  seats: number[];
  total: number;
  parkName?: string | null;
  parkAddress?: string | null;
  dropoff?: string | null;
};

const ticketUrl = (ref: string) => `${SITE}/booking/${encodeURIComponent(ref)}`;
const route = (t: { origin: string; destination: string }) => `${t.origin} → ${t.destination}`;
const seatsText = (s: number[]) => (s.length === 1 ? `Seat ${s[0]}` : `Seats ${s.join(", ")}`);
const day = (iso: string) => fmtLagosDay(iso) || fmtWhen(iso);
const time = (iso: string) => fmtLagosTime(iso) || fmtWhen(iso);

function tripTable(t: TripInfo, totalLabel?: string): string {
  const rows: Array<[string, string]> = [
    ["Trip", route(t)],
    ["Leaves", fmtWhen(t.departAt)],
    ["Seat", seatsText(t.seats).replace(/^Seats? /, "")],
    ["Pick-up", [t.parkName, t.parkAddress].filter(Boolean).join(", ") || "Shown on your ticket"],
  ];
  if (t.dropoff || t.destination === "Abuja")
    rows.push(["Drop-off", t.dropoff || RULES.abujaDropoff]);
  if (totalLabel) rows.push([totalLabel, money(t.total)]);
  return kv(rows);
}

/** True when customers pay through Paystack (keys set); false = manual transfer. */
type PayMode = { payOnline?: boolean };

export function welcomeEmail(input: { name: string } & PayMode) {
  const howToPay = input.payOnline
    ? "You pay online with a card, bank transfer or USSD"
    : "You pay by bank transfer";
  const html = shell(
    "Welcome to Jos Express",
    `${hi(input.name)}
     ${p("Thanks for joining Jos Express. I'm Mark, and I look after every trip we run.")}
     ${p(`Here's how it works: you pick your seat online, and guaranteed departures leave on time even if the car isn't full. ${howToPay}, and you can cancel free until ${cutoffLabel()}.`)}
     ${button(SITE, "Book a seat")}
     ${p("If you ever need anything, reply to this email. It comes straight to me.")}
     ${signoff()}`,
    { preheader: "Your seat, booked online. Here's how it works." },
  );
  return { subject: "Welcome to Jos Express", html };
}

/** Stage 1 (unpaid hold) and stage 2 (payment confirmed). */
export function bookingConfirmationEmail(
  input: TripInfo &
    PayMode & {
      /** False for an unpaid hold: the email asks for payment. */
      paid: boolean;
      /** When an unpaid hold is released. */
      holdUntil?: string | null;
    },
) {
  if (!input.paid && input.payOnline) {
    const until = input.holdUntil ? ` (until ${esc(time(input.holdUntil))})` : "";
    const html = shell(
      "Your seat is on hold",
      `${hi(input.passengerName)}
       ${p(`I'm holding your seat on the ${esc(time(input.departAt))} car to ${esc(input.destination)} on ${esc(day(input.departAt))}. The hold lasts ${RULES.holdMinutes} minutes${until}.`)}
       ${p(`To lock it in, pay <strong>${esc(money(input.total))}</strong> by card, bank transfer or USSD. It takes a minute, and your seat is confirmed the moment it goes through.`)}
       ${button(`${ticketUrl(input.reference)}?pay=1`, `Pay ${money(input.total)} now`)}
       ${p(`Payments are handled securely by Paystack. Stuck? WhatsApp me on ${esc(RULES.supportPhoneDisplay)}.`)}
       <p style="margin:0;color:${MUTED};font-size:13px;">Plans change? You can cancel free until ${cutoffLabel()}.</p>
       ${signoff()}`,
      {
        preheader: `Pay ${money(input.total)} within ${RULES.holdMinutes} minutes to keep your seat.`,
      },
    );
    return { subject: `Your seat is on hold — ${input.reference}`, html };
  }
  if (!input.paid) {
    const until = input.holdUntil ? ` (until ${esc(time(input.holdUntil))})` : "";
    const html = shell(
      "Your seat is on hold",
      `${hi(input.passengerName)}
       ${p(`I'm holding your seat on the ${esc(time(input.departAt))} car to ${esc(input.destination)} on ${esc(day(input.departAt))}. The hold lasts ${RULES.holdMinutes} minutes${until}.`)}
       ${p(`<strong>To lock it in, transfer ${esc(money(input.total))} to:</strong>`)}
       ${kv([
         ["Bank", RULES.bank.bankName],
         ["Account name", RULES.bank.accountName],
         ["Account number", RULES.bank.accountNumber],
         ["Narration", input.reference],
       ])}
       ${p(`Then WhatsApp the receipt to me on ${esc(RULES.supportPhoneDisplay)}. I'll confirm your seat as soon as I see it.`)}
       ${button(ticketUrl(input.reference), "View my booking")}
       <p style="margin:0;color:${MUTED};font-size:13px;">Plans change? You can cancel free until ${cutoffLabel()}.</p>
       ${signoff()}`,
      {
        preheader: `Transfer ${money(input.total)} within ${RULES.holdMinutes} minutes to keep your seat.`,
      },
    );
    return {
      subject: `Your seat is on hold — ${input.reference}`,
      html,
    };
  }
  const html = shell(
    "You're booked",
    `${hi(input.passengerName)}
     ${p(`Your payment's in. You're on the ${esc(time(input.departAt))} car to ${esc(input.destination)} on ${esc(day(input.departAt))}.`)}
     ${refBlock(input.reference)}
     ${tripTable(input, "Paid")}
     ${p("Please be at the park 15 minutes early. We leave on time.")}
     ${button(ticketUrl(input.reference), "View my ticket")}
     <p style="margin:0;color:${MUTED};font-size:13px;">You can cancel free until ${cutoffLabel()}. After that, or if you miss the car, the fare isn't refundable.</p>
     ${signoff()}`,
    { preheader: `See you on ${day(input.departAt)} at ${time(input.departAt)}.` },
  );
  return { subject: `You're booked for ${day(input.departAt)} — ${input.reference}`, html };
}

/** Hold ran out with no payment. */
export function holdExpiredEmail(input: TripInfo & PayMode) {
  const paidHint = input.payOnline
    ? `Were you charged? Reply or WhatsApp me on ${esc(RULES.supportPhoneDisplay)} and I'll sort it out right away.`
    : `Already paid? Reply or WhatsApp the receipt to ${esc(RULES.supportPhoneDisplay)} and I'll sort it out right away.`;
  const html = shell(
    "Your hold ran out",
    `${hi(input.passengerName)}
     ${p(`I didn't see a payment for ${esc(input.reference)}, so I've let the seat go.`)}
     ${p(paidHint)}
     ${p("Still want to travel? There may be a seat left.")}
     ${button(SITE, "Book again")}
     ${signoff()}`,
    { preheader: "No payment came in, so the seat was released." },
  );
  return { subject: `Your seat hold ran out — ${input.reference}`, html };
}

export function cancelledEmail(
  input: TripInfo & { refundDue: boolean; byUs: boolean; tripCancelled?: boolean },
) {
  const lead = input.tripCancelled
    ? `I'm sorry: the ${esc(time(input.departAt))} departure to ${esc(input.destination)} on ${esc(day(input.departAt))} is cancelled, so your booking ${esc(input.reference)} is cancelled too.`
    : input.byUs
      ? `I've had to cancel your booking ${esc(input.reference)} for ${esc(day(input.departAt))}. I'm sorry about that.`
      : `Done. Your booking ${esc(input.reference)} for ${esc(day(input.departAt))} is cancelled.`;
  const move = input.tripCancelled
    ? p(
        `Rather travel on another day instead of a refund? Reply or WhatsApp me on ${esc(RULES.supportPhoneDisplay)} and I'll move you to another departure at no extra cost.`,
      )
    : "";
  const refund = input.refundDue
    ? p(
        `Your refund of <strong>${esc(money(input.total))}</strong> is on its way. If I don't have your account details yet, I'll message you on WhatsApp. I'll email you once it's sent.`,
      )
    : "";
  const html = shell(
    "Booking cancelled",
    `${hi(input.passengerName)}
     ${p(lead)}
     ${refund}
     ${move}
     ${input.tripCancelled ? "" : p("Whenever you're ready to travel, booking another seat takes about a minute.")}
     ${button(SITE, "Book another trip")}
     ${signoff()}`,
    { preheader: input.refundDue ? "Your refund is on its way." : "Your booking is cancelled." },
  );
  return { subject: `Booking cancelled — ${input.reference}`, html };
}

export function refundSentEmail(input: TripInfo) {
  const html = shell(
    "Your refund is sent",
    `${hi(input.passengerName)}
     ${p(`I've sent your refund of <strong>${esc(money(input.total))}</strong> for ${esc(input.reference)}.`)}
     ${p("It usually lands the same day. If you don't see it by tomorrow, reply here and I'll chase it.")}
     ${signoff()}`,
    { preheader: `${money(input.total)} is on its way back to you.` },
  );
  return { subject: `Your refund is sent — ${input.reference}`, html };
}

/** Night before, after the 8pm cut-off. */
export function nightBeforeEmail(input: TripInfo) {
  const html = shell(
    "See you tomorrow",
    `${hi(input.passengerName)}
     ${p(`Quick note before tomorrow. Your car to ${esc(input.destination)} leaves at <strong>${esc(time(input.departAt))}</strong>.`)}
     ${tripTable(input)}
     ${p("Get there 15 minutes early and show your booking reference at the park. Bring an ID.")}
     ${refBlock(input.reference)}
     ${p(`Running late or stuck? WhatsApp me on ${esc(RULES.supportPhoneDisplay)}.`)}
     ${signoff()}`,
    { preheader: `Car leaves at ${time(input.departAt)}. Be there 15 minutes early.` },
  );
  return { subject: `Tomorrow, ${time(input.departAt)}: ${route(input)}`, html };
}

/** Morning of the trip, about two hours before. */
export function departureReminderEmail(input: TripInfo) {
  const html = shell(
    "Leaving soon",
    `${hi(input.passengerName)}
     ${p(`Your car to ${esc(input.destination)} leaves at <strong>${esc(time(input.departAt))}</strong>${input.parkName ? ` from ${esc(input.parkName)}` : ""}. Time to head over.`)}
     ${refBlock(input.reference)}
     ${p(`If anything's wrong, WhatsApp me now on ${esc(RULES.supportPhoneDisplay)}.`)}
     ${signoff()}`,
    { preheader: `${seatsText(input.seats)}, leaving ${time(input.departAt)}.` },
  );
  return { subject: `Leaving at ${time(input.departAt)} — ${input.reference}`, html };
}

export function noShowEmail(input: TripInfo) {
  const html = shell(
    "We missed you",
    `${hi(input.passengerName)}
     ${p(`The ${esc(time(input.departAt))} car left without you today. I hope everything's okay.`)}
     ${p("A missed trip isn't refundable, but your next seat is quick to book.")}
     ${button(SITE, "Book another trip")}
     ${p("If something went wrong on our side, reply and tell me. I want to know.")}
     ${signoff()}`,
    { preheader: "The car left without you today." },
  );
  return { subject: "We missed you this morning", html };
}

/** A few hours after arrival. */
export function feedbackEmail(input: TripInfo) {
  const html = shell(
    "How was the trip?",
    `${hi(input.passengerName)}
     ${p(`Hope you got to ${esc(input.destination)} well.`)}
     ${p("Quick question: how was the ride? Just hit reply. One line is plenty, and I read every one.")}
     ${p("Thanks for riding with us.")}
     ${signoff()}`,
    { preheader: "One line is plenty. I read every reply." },
  );
  return { subject: `How was your trip to ${input.destination}?`, html };
}

/** Retention: a few days after a trip. */
export function rebookEmail(input: TripInfo & { unsubscribeUrl: string }) {
  const html = shell(
    "Need another ride?",
    `${hi(input.passengerName)}
     ${p(`If you're travelling again soon, the ${esc(time(input.departAt))} car to ${esc(input.destination)} runs again, and guaranteed departures leave even when they aren't full.`)}
     ${p("Booking takes about a minute.")}
     ${button(SITE, "Book a seat")}
     ${signoff()}`,
    { preheader: "Your next seat is a minute away.", unsubscribeUrl: input.unsubscribeUrl },
  );
  return { subject: "Need another ride?", html };
}

/** Retention: a month after the last trip, no booking since. */
export function winbackEmail(input: TripInfo & { unsubscribeUrl: string }) {
  const html = shell(
    "It's been a while",
    `${hi(input.passengerName)}
     ${p(`It's been about a month since your trip to ${esc(input.destination)}. Same comfortable seat, same ${esc(time(input.departAt))} start.`)}
     ${p(`You can still cancel free until ${cutoffLabel()}, so there's no risk in booking early.`)}
     ${button(SITE, "Book a seat")}
     ${signoff()}`,
    { preheader: "Your seat is waiting.", unsubscribeUrl: input.unsubscribeUrl },
  );
  return { subject: "It's been a while", html };
}

/** Departure time changed, or the booking was moved to another departure. */
export function tripChangedEmail(
  input: TripInfo & { change: "time" | "moved"; previousDepartAt: string },
) {
  const was = `${day(input.previousDepartAt)} at ${time(input.previousDepartAt)}`;
  const now = `${day(input.departAt)} at ${time(input.departAt)}`;
  const lead =
    input.change === "moved"
      ? `Your booking ${esc(input.reference)} has moved to the ${esc(time(input.departAt))} departure to ${esc(input.destination)} on ${esc(day(input.departAt))}.`
      : `The departure time for your booking ${esc(input.reference)} has changed.`;
  const html = shell(
    input.change === "moved" ? "Your trip has moved" : "New departure time",
    `${hi(input.passengerName)}
     ${p(lead)}
     ${tripTable(input)}
     ${p(`Was: ${esc(was)}. Now: <strong>${esc(now)}</strong>.`)}
     ${p(`If the new time doesn't work for you, reply or WhatsApp me on ${esc(RULES.supportPhoneDisplay)} and I'll sort out another departure or a refund.`)}
     ${button(`${SITE}/booking/${encodeURIComponent(input.reference)}`, "View your ticket")}
     ${signoff()}`,
    { preheader: `Now leaving ${now}.` },
  );
  return {
    subject:
      input.change === "moved"
        ? `Your trip has moved: ${now} — ${input.reference}`
        : `New departure time: ${now} — ${input.reference}`,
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
