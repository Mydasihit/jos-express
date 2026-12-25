// The admin booking search, kept separate from the server function so it can
// be run against the database directly.

import { lagosDayBounds } from "./pilot.config";

export type BookingFilters = {
  q?: string;
  status?: string;
  routeId?: string;
  from?: string;
  to?: string;
  limit: number;
};

const SELECT =
  "id, reference, status, seats, total, contact_name, contact_phone, contact_email, refund_due, cancel_reason, payment_method, paid_at, created_at, booking_passengers(id, full_name, phone, seat_no), trips!inner(id, route_id, depart_at, capacity, routes(origin, destination), vehicles(front_seats, seats_per_row))";

/** Characters that have a meaning inside a PostgREST or() filter. */
const safe = (s: string) => s.replace(/[,()%*\\:"]/g, " ").trim();

export async function queryBookings(sb: any, f: BookingFilters) {
  let q = sb.from("bookings").select(SELECT, { count: "exact" });
  if (f.status === "refund_due") q = q.eq("refund_due", true);
  else if (f.status) q = q.eq("status", f.status);
  if (f.routeId) q = q.eq("trips.route_id", f.routeId);
  if (f.from) q = q.gte("trips.depart_at", lagosDayBounds(f.from).start);
  if (f.to) q = q.lte("trips.depart_at", lagosDayBounds(f.to).end);

  const term = safe(f.q ?? "");
  if (term) {
    const digits = term.replace(/\D/g, "");
    // 0814…, +234814… and 814… all match the stored 234814… number.
    const phone = digits.length >= 4 ? digits.replace(/^(234|0)/, "") : "";
    const byName = sb.from("booking_passengers").select("booking_id").limit(100);
    const { data: pax, error: pErr } = await (phone
      ? byName.or(`full_name.ilike.%${term}%,phone.ilike.%${phone}%`)
      : byName.ilike("full_name", `%${term}%`));
    if (pErr) throw new Error(pErr.message);
    const ors = [
      `reference.ilike.%${term}%`,
      `contact_name.ilike.%${term}%`,
      `contact_email.ilike.%${term}%`,
    ];
    if (phone) ors.push(`contact_phone.ilike.%${phone}%`);
    const ids = [...new Set((pax ?? []).map((p: any) => p.booking_id))];
    if (ids.length) ors.push(`id.in.(${ids.join(",")})`);
    q = q.or(ors.join(","));
  }

  const { data, error, count } = await q.order("created_at", { ascending: false }).limit(f.limit);
  if (error) throw new Error(error.message);
  return { total: (count ?? 0) as number, rows: (data ?? []) as any[] };
}
