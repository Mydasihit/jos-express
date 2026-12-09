// SMS texts. Kept to the GSM-7 alphabet (no ₦, no arrows, no curly quotes):
// one non-GSM character switches the whole message to UCS-2, which cuts
// a part from 160 to 70 characters and multiplies the cost.

import { PILOT, displayPhone, fmtLagosDay, fmtLagosTime } from "../pilot.config";

export type MessageEvent =
  | "held"
  | "paid"
  | "evening_reminder"
  | "departure_reminder"
  | "cancelled"
  | "expired"
  | "refunded";

export type MessageBooking = {
  reference: string;
  total: number;
  seats: number[];
  hold_until: string | null;
  refund_due: boolean;
  trip: { from: string; to: string; depart_at: string; park_name: string | null };
};

const APP = (process.env.PUBLIC_APP_URL ?? "https://josexpress.online").replace(/\/$/, "");

export const ticketLink = (ref: string) => `${APP}/booking/${ref}`;

const naira = (n: number) => `N${n.toLocaleString("en-NG")}`;
const time = (iso: string | null) => fmtLagosTime(iso).replace(/\s/g, "").toLowerCase();
const seats = (s: number[]) => `seat${s.length > 1 ? "s" : ""} ${s.join(",")}`;
const park = (p: string | null) => p ?? "the park";

export function smsText(event: MessageEvent, b: MessageBooking): string {
  const link = ticketLink(b.reference);
  const t = b.trip;
  switch (event) {
    case "held":
      return `Jos Express: seat held, ${b.reference}. Pay ${naira(b.total)} by ${time(b.hold_until)} or it is released. Ticket: ${link}`;
    case "paid":
      return `Jos Express: paid, ${seats(b.seats)} confirmed. ${t.from} to ${t.to} ${fmtLagosDay(t.depart_at)} ${time(t.depart_at)}. Ticket: ${link}`;
    case "evening_reminder":
      return `Jos Express: ${t.from} to ${t.to} tomorrow ${time(t.depart_at)}, ${seats(b.seats)}, ${park(t.park_name)}. Come 15 min early. ${link}`;
    case "departure_reminder":
      return `Jos Express: your car leaves ${time(t.depart_at)} from ${park(t.park_name)}, ${seats(b.seats)}. Ticket: ${link}`;
    case "cancelled":
      return b.refund_due
        ? `Jos Express: ${b.reference} is cancelled. Your ${naira(b.total)} refund is on the way. ${link}`
        : `Jos Express: ${b.reference} is cancelled and the seat released. ${link}`;
    case "expired":
      return `Jos Express: hold ${b.reference} expired, seat released. Paid already? WhatsApp ${displayPhone(PILOT.whatsappNumber).replace(/\s/g, "")}. ${link}`;
    case "refunded":
      return `Jos Express: your ${naira(b.total)} refund for ${b.reference} has been sent. ${link}`;
  }
}

/** True if every character is in the GSM 03.38 basic set. */
export function isGsm7(text: string) {
  return /^[A-Za-z0-9 @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà]*$/.test(
    text,
  );
}
