import { useStaffRules } from "@/lib/use-staff-rules";
import { privatePage } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/role-shell";
import { adminSeoDeskFn } from "@/lib/seo-admin.functions";
import {
  adminPilotDayFn,
  adminPilotMetricsFn,
  adminBookingActionFn,
  adminTripUpdateFn,
  adminSetFutureGuaranteeFn,
  type DeskTrip,
  type DeskBooking,
} from "@/lib/pilot.functions";
import { formatNGN } from "@/lib/format";
import {
  RULES,
  addDays,
  displayPhone,
  fmtLagosDateTime,
  fmtLagosDay,
  fmtLagosTime,
  lagosToday,
  bankConfigured,
  toIntlPhone,
  waLink,
} from "@/lib/pilot.config";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Loader2,
  MessageCircle,
  Phone,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";

export const Route = createFileRoute("/admin/pilot")({
  // ?date=YYYY-MM-DD opens the desk on that day (handy for shared links).
  validateSearch: (s: Record<string, unknown>): { date?: string } =>
    typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? { date: s.date } : {},
  head: () => privatePage("Operations"),
  component: PilotDesk,
});

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  reserved: { label: "Awaiting payment", cls: "bg-warning/20 text-warning-foreground" },
  paid: { label: "Paid", cls: "bg-success/15 text-success" },
  checked_in: { label: "Checked in", cls: "bg-success/15 text-success" },
  boarded: { label: "Boarded", cls: "bg-primary-soft text-primary" },
  completed: { label: "Completed", cls: "bg-muted text-muted-foreground" },
  no_show: { label: "No-show", cls: "bg-destructive/15 text-destructive" },
  cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground" },
  refunded: { label: "Refunded", cls: "bg-muted text-muted-foreground" },
};
const CONFIRMED = ["paid", "checked_in", "boarded", "completed"];

function PilotDesk() {
  useStaffRules();
  const qc = useQueryClient();
  const initial = Route.useSearch().date;
  const [date, setDate] = useState(() => initial ?? lagosToday());
  const dayFn = useServerFn(adminPilotDayFn);
  const metricsFn = useServerFn(adminPilotMetricsFn);
  const futureFn = useServerFn(adminSetFutureGuaranteeFn);

  const day = useQuery({
    queryKey: ["pilot", "day", date],
    queryFn: () => dayFn({ data: { date } }),
    refetchInterval: 60_000,
  });
  const metrics = useQuery({
    queryKey: ["pilot", "metrics"],
    queryFn: () => metricsFn(),
    refetchInterval: 120_000,
  });

  const seoDesk = useSeoDesk();
  const refresh = () => qc.invalidateQueries({ queryKey: ["pilot"] });

  const future = useMutation({
    mutationFn: (guaranteed: boolean) => futureFn({ data: { guaranteed } }),
    onSuccess: (r, guaranteed) => {
      toast.success(
        `${r.updated} future departure${r.updated === 1 ? "" : "s"} now ${guaranteed ? "guaranteed" : "depart when full"}`,
      );
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const m = metrics.data;
  const reservePct = m
    ? Math.min(100, Math.round((m.reserveSpent / RULES.guaranteeReserve) * 100))
    : 0;
  const forbidden = (day.error as Error | null)?.message === "Forbidden";

  return (
    <>
      <PageHeader title="Operations" subtitle="Payments, driver lists, boarding and the numbers" />
      <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        {forbidden && (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            You need the Super Admin role for this page.
          </div>
        )}

        {(seoDesk.data?.stale ?? 0) > 0 && (
          <a
            href="/admin/market-fares"
            className="flex gap-2 rounded-2xl bg-warning/20 p-4 text-sm text-warning-foreground"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {seoDesk.data!.stale} competitor{" "}
              {seoDesk.data!.stale === 1 ? "price is" : "prices are"} over 45 days old. The fare
              pages show a warning until you re-check them. <u>Update market fares</u>
            </span>
          </a>
        )}

        {!bankConfigured() && (
          <div className="flex gap-2 rounded-2xl bg-warning/20 p-4 text-sm text-warning-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Bank details are missing. Fill them in{" "}
              <a href="/admin/settings" className="font-semibold underline">
                Settings
              </a>{" "}
              before customers book.
            </span>
          </div>
        )}

        {m && (
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat
                label="Seats sold"
                value={String(m.seatsSold)}
                sub={`${m.bookingsPaid} bookings`}
              />
              <Stat
                label="Ticket sales"
                value={formatNGN(m.gmv)}
                sub={`≈ ${formatNGN(m.gmv - m.seatsSold * RULES.seatCost)} margin`}
              />
              <Stat
                label="Fill rate (past)"
                value={
                  m.seatsOffered ? `${Math.round((m.seatsSold / m.seatsOffered) * 100)}%` : "—"
                }
                sub={`${m.departuresWithSales}/${m.departures} departures sold`}
              />
              <Stat
                label="No-shows"
                value={String(m.noShows)}
                sub={`${m.customerCancels} cancels · ${m.paymentTimeouts} unpaid`}
              />
            </div>
            <div className="rounded-2xl bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold">Empty-seat reserve</span>
                <span className="text-muted-foreground">
                  {formatNGN(m.reserveSpent)} of {formatNGN(RULES.guaranteeReserve)} used
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full ${reservePct >= 100 ? "bg-destructive" : reservePct >= 75 ? "bg-warning" : "bg-primary"}`}
                  style={{ width: `${reservePct}%` }}
                />
              </div>
              {reservePct >= 100 && (
                <p className="mt-2 text-xs font-semibold text-destructive">
                  Reserve used up. Stop rule: switch future departures to "departs when full".
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    confirm(
                      "Switch ALL future departures to 'departs when full'? Customers will see priority boarding instead of a guaranteed time.",
                    ) && future.mutate(false)
                  }
                  disabled={future.isPending}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-destructive/40 px-3 text-xs font-semibold text-destructive"
                >
                  <ShieldOff className="h-4 w-4" /> Pause guarantee (stop rule)
                </button>
                <button
                  onClick={() => future.mutate(true)}
                  disabled={future.isPending}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold"
                >
                  <ShieldCheck className="h-4 w-4" /> Restore guarantee
                </button>
              </div>
              {(m.awaitingPayment > 0 || m.refundsDue > 0) && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {m.awaitingPayment > 0 && (
                    <>
                      <b className="text-foreground">{m.awaitingPayment}</b> awaiting payment.{" "}
                    </>
                  )}
                  {m.refundsDue > 0 && (
                    <>
                      <b className="text-destructive">
                        {m.refundsDue} refund{m.refundsDue === 1 ? "" : "s"} due
                      </b>{" "}
                      ({formatNGN(m.refundsDueAmount)}).
                    </>
                  )}
                </p>
              )}
              {m.bySource.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Seats by source: {m.bySource.map((s) => `${s.source} ${s.seats}`).join(" · ")}
                </p>
              )}
            </div>
          </section>
        )}

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-card p-2 shadow-card">
          <button
            onClick={() => setDate(addDays(date, -1))}
            className="grid h-11 w-11 place-items-center rounded-xl hover:bg-muted"
            aria-label="Previous day"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="font-display text-base font-bold">
              {fmtLagosDay(`${date}T12:00:00+01:00`)}
            </p>
            <button
              onClick={() => setDate(lagosToday())}
              className="text-xs font-semibold text-primary"
            >
              Today
            </button>
            <span className="mx-1 text-xs text-muted-foreground">·</span>
            <button
              onClick={() => setDate(addDays(lagosToday(), 1))}
              className="text-xs font-semibold text-primary"
            >
              Tomorrow
            </button>
          </div>
          <button
            onClick={() => setDate(addDays(date, 1))}
            className="grid h-11 w-11 place-items-center rounded-xl hover:bg-muted"
            aria-label="Next day"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {day.isLoading && (
          <div className="grid h-24 place-items-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {day.data && day.data.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            No departures on this day.{" "}
            <Link to="/admin/departures" className="font-semibold text-primary">
              Schedule departures
            </Link>
          </div>
        )}
        {day.data?.map((t) => (
          <TripCard key={t.id} trip={t} onChange={refresh} />
        ))}
      </div>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-card">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function driverListText(t: DeskTrip) {
  const confirmed = t.bookings.filter((b) => CONFIRMED.includes(b.status));
  const seatsTaken = new Set<number>();
  const lines: string[] = [];
  let i = 1;
  for (const b of confirmed) {
    for (const p of b.passengers) {
      seatsTaken.add(p.seat_no);
      lines.push(
        `${i++}. Seat ${p.seat_no}${p.seat_no === 1 ? " (front)" : ""}: ${p.full_name} (${displayPhone(p.phone ?? b.contact_phone)}) · ${b.reference}`,
      );
    }
  }
  const free = Array.from({ length: t.capacity }, (_, k) => k + 1).filter(
    (s) => !seatsTaken.has(s),
  );
  return [
    "JOS EXPRESS: CONFIRMED PASSENGER LIST",
    `${t.from} → ${t.to} · ${fmtLagosDateTime(t.depart_at)}`,
    `${seatsTaken.size} of ${t.capacity} seats confirmed`,
    "",
    ...(lines.length ? lines : ["No Jos Express passengers on this departure."]),
    "",
    free.length
      ? `Released to you: seat${free.length === 1 ? "" : "s"} ${free.join(", ")}.`
      : "All seats are Jos Express passengers.",
    t.guaranteed
      ? `Guaranteed departure: leave by ${fmtLagosTime(new Date(new Date(t.depart_at).getTime() + RULES.departureWindowMinutes * 60_000).toISOString())}.`
      : "Departs when full. Jos Express passengers board first.",
    "Payment is sent by transfer at departure once our passengers are seated.",
  ].join("\n");
}

function TripCard({ trip: t, onChange }: { trip: DeskTrip; onChange: () => void }) {
  const updateFn = useServerFn(adminTripUpdateFn);
  const [cost, setCost] = useState(String(t.guarantee_cost || ""));
  const [showClosed, setShowClosed] = useState(false);

  const update = useMutation({
    mutationFn: (patch: {
      guaranteed?: boolean;
      guaranteeCost?: number;
      status?: "scheduled" | "boarding" | "departed" | "completed" | "cancelled";
    }) => updateFn({ data: { tripId: t.id, ...patch } }),
    onSuccess: () => {
      toast.success("Departure updated");
      onChange();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const active = t.bookings.filter(
    (b) => !["cancelled", "refunded"].includes(b.status) || b.refund_due,
  );
  const closed = t.bookings.filter((b) => !active.includes(b));
  const confirmedSeats = t.bookings
    .filter((b) => CONFIRMED.includes(b.status))
    .reduce((s, b) => s + b.seats.length, 0);
  const heldSeats = t.bookings
    .filter((b) => b.status === "reserved")
    .reduce((s, b) => s + b.seats.length, 0);
  // A no-show keeps their seat (fare forfeited), so it is not free to sell;
  // this matches trips.seats_taken and the walk-in seat check.
  const noShowSeats = t.bookings
    .filter((b) => b.status === "no_show")
    .reduce((s, b) => s + b.seats.length, 0);
  const freeSeats = Math.max(0, t.capacity - confirmedSeats - heldSeats - noShowSeats);
  const cutoffPassed = t.booking_cutoff_at
    ? new Date(t.booking_cutoff_at).getTime() < Date.now()
    : false;
  const list = driverListText(t);

  const copyList = async () => {
    try {
      await navigator.clipboard.writeText(list);
      toast.success("Driver list copied");
    } catch {
      toast.error("Copy failed. Use the WhatsApp button instead.");
    }
  };

  return (
    <section className="space-y-3 rounded-2xl bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-xl font-bold">
            {fmtLagosTime(t.depart_at)} · {t.from} → {t.to}
          </p>
          <p className="text-xs text-muted-foreground">
            {t.park_name ?? "No park"}
            {t.dropoff_point ? ` → ${t.dropoff_point}` : ""} · {formatNGN(t.fare)}/seat · status{" "}
            {t.status}
          </p>
          <p className="mt-1 text-xs">
            <b>{confirmedSeats}</b> paid · <b>{heldSeats}</b> held · <b>{freeSeats}</b> free of{" "}
            {t.capacity}
            {noShowSeats > 0 && (
              <>
                {" "}
                · <b>{noShowSeats}</b> no-show
              </>
            )}
            <span className="text-muted-foreground">
              {" "}
              · booking{" "}
              {cutoffPassed ? "closed" : `closes ${fmtLagosDateTime(t.booking_cutoff_at)}`}
            </span>
          </p>
        </div>
        <button
          onClick={() => update.mutate({ guaranteed: !t.guaranteed })}
          className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${t.guaranteed ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}
        >
          {t.guaranteed ? <ShieldCheck className="h-4 w-4" /> : <ShieldOff className="h-4 w-4" />}
          {t.guaranteed ? "Guaranteed" : "Departs when full"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={copyList}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-semibold"
        >
          <ClipboardCopy className="h-4 w-4" /> Copy driver list
        </button>
        <a
          href={waLink(null, list)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-success px-3 text-xs font-semibold text-success-foreground"
        >
          <MessageCircle className="h-4 w-4" /> Send list on WhatsApp
        </a>
        {t.status === "scheduled" && (
          <button
            onClick={() => update.mutate({ status: "departed" })}
            className="inline-flex h-10 items-center rounded-xl border border-border px-3 text-xs font-semibold"
          >
            Mark departed
          </button>
        )}
        {t.status === "departed" && (
          <button
            onClick={() => update.mutate({ status: "completed" })}
            className="inline-flex h-10 items-center rounded-xl border border-border px-3 text-xs font-semibold"
          >
            Mark arrived
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate({ guaranteeCost: parseInt(cost) || 0 });
        }}
        className="flex flex-wrap items-end gap-2 rounded-xl bg-muted/40 p-3"
      >
        <label className="text-xs text-muted-foreground">
          Reserve spent on empty seats (₦)
          <input
            className="input mt-1 w-40"
            inputMode="numeric"
            value={cost}
            onChange={(e) => setCost(e.target.value.replace(/\D/g, ""))}
            placeholder="0"
          />
        </label>
        <button className="h-11 rounded-xl border border-border px-3 text-xs font-semibold">
          Save
        </button>
        <span className="text-[11px] text-muted-foreground">
          e.g. 1 empty seat at ₦17,000, minus ₦11,200 from a regular passenger = 5800
        </span>
      </form>

      {active.length === 0 && <p className="text-sm text-muted-foreground">No bookings yet.</p>}
      <ul className="space-y-2">
        {active.map((b) => (
          <BookingRow key={b.id} b={b} trip={t} onChange={onChange} />
        ))}
      </ul>
      {closed.length > 0 && (
        <div>
          <button
            onClick={() => setShowClosed((v) => !v)}
            className="text-xs font-semibold text-muted-foreground underline"
          >
            {showClosed ? "Hide" : "Show"} {closed.length} cancelled/expired
          </button>
          {showClosed && (
            <ul className="mt-2 space-y-2">
              {closed.map((b) => (
                <BookingRow key={b.id} b={b} trip={t} onChange={onChange} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function useSeoDesk() {
  const fn = useServerFn(adminSeoDeskFn);
  return useQuery({ queryKey: ["pilot", "seo-desk"], queryFn: () => fn(), staleTime: 300_000 });
}

function BookingRow({
  b,
  trip,
  onChange,
}: {
  b: DeskBooking;
  trip: DeskTrip;
  onChange: () => void;
}) {
  const actionFn = useServerFn(adminBookingActionFn);
  const act = useMutation({
    mutationFn: (
      action: "confirm_paid" | "mark_boarded" | "mark_no_show" | "cancel" | "mark_refunded",
    ) => actionFn({ data: { bookingId: b.id, action } }),
    onSuccess: () => {
      toast.success("Booking updated");
      onChange();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const st = STATUS_LABEL[b.status] ?? { label: b.status, cls: "bg-muted" };
  const phone = toIntlPhone(b.contact_phone);
  const ticketUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/booking/${b.reference}`
      : `/booking/${b.reference}`;
  const reminder =
    b.status === "reserved"
      ? `Hi ${b.contact_name ?? ""}, your Jos Express seat (${b.reference}) is held but we haven't received your payment of ${formatNGN(b.total)} yet. Pay here: ${ticketUrl}`
      : `Hi ${b.contact_name ?? ""}, reminder from Jos Express: ${trip.from} → ${trip.to}, ${fmtLagosDateTime(trip.depart_at)}, seat ${b.seats.join(", ")}, from ${trip.park_name ?? "the park"}. Please arrive 15 minutes early. Ticket: ${ticketUrl}`;
  const reviewUrl = useSeoDesk().data?.reviewUrl;
  const travelled =
    ["boarded", "completed"].includes(b.status) && new Date(trip.depart_at).getTime() < Date.now();
  // One plain ask, no incentive (Google policy and ours).
  const reviewAsk = reviewUrl
    ? `Hi ${b.contact_name ?? ""}, thanks for travelling with Jos Express. If you have a minute, would you leave us a Google review? It helps other travellers find us: ${reviewUrl}`
    : null;
  const confirmThen = (msg: string, action: Parameters<typeof act.mutate>[0]) => {
    if (confirm(msg)) act.mutate(action);
  };

  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {b.contact_name ?? b.passengers[0]?.full_name ?? "—"}{" "}
            <span className="font-mono text-xs text-muted-foreground">{b.reference}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            Seat {b.seats.join(", ")} · {formatNGN(b.total)} ·{" "}
            {b.channel === "walk_in" ? "walk-in" : b.source || "direct"} · booked{" "}
            {fmtLagosDateTime(b.created_at)}
          </p>
          {b.passengers.length > 1 && (
            <p className="text-xs text-muted-foreground">
              {b.passengers.map((p) => `${p.seat_no}: ${p.full_name}`).join(" · ")}
            </p>
          )}
          {b.cancel_reason && (
            <p className="text-xs text-muted-foreground">
              Reason: {b.cancel_reason.replace("_", " ")}
            </p>
          )}
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>
          {st.label}
        </span>
      </div>
      {b.refund_due && (
        <p className="mt-2 rounded-lg bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
          Refund due: {formatNGN(b.total)}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        {phone && (
          <>
            <a
              href={`tel:+${phone}`}
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold"
            >
              <Phone className="h-3.5 w-3.5" /> {displayPhone(b.contact_phone)}
            </a>
            <a
              href={waLink(phone, reminder)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold"
            >
              <MessageCircle className="h-3.5 w-3.5" />{" "}
              {b.status === "reserved" ? "Chase payment" : "Reminder"}
            </a>
            {travelled && reviewAsk && (
              <a
                href={waLink(phone, reviewAsk)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Ask for review
              </a>
            )}
          </>
        )}
        {(b.status === "reserved" ||
          (b.status === "cancelled" && b.cancel_reason === "payment_timeout")) && (
          <button
            disabled={act.isPending}
            onClick={() =>
              confirmThen(
                `Confirm you received ${formatNGN(b.total)} for ${b.reference}?`,
                "confirm_paid",
              )
            }
            className="h-11 rounded-lg bg-success px-3 text-xs font-semibold text-success-foreground"
          >
            Confirm payment
          </button>
        )}
        {["paid", "checked_in"].includes(b.status) && (
          <>
            <button
              disabled={act.isPending}
              onClick={() => act.mutate("mark_boarded")}
              className="h-11 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
            >
              Boarded
            </button>
            <button
              disabled={act.isPending}
              onClick={() =>
                confirmThen(`Mark ${b.reference} as a no-show? The fare is kept.`, "mark_no_show")
              }
              className="h-11 rounded-lg border border-border px-3 text-xs font-semibold"
            >
              No-show
            </button>
          </>
        )}
        {["reserved", "paid", "checked_in"].includes(b.status) && (
          <button
            disabled={act.isPending}
            onClick={() =>
              confirmThen(
                b.status === "reserved"
                  ? `Cancel ${b.reference} and release the seat?`
                  : `Cancel ${b.reference}? It will be marked refund due.`,
                "cancel",
              )
            }
            className="h-11 rounded-lg border border-destructive/40 px-3 text-xs font-semibold text-destructive"
          >
            Cancel
          </button>
        )}
        {b.refund_due && (
          <button
            disabled={act.isPending}
            onClick={() =>
              confirmThen(
                `Mark ${formatNGN(b.total)} refunded for ${b.reference}?`,
                "mark_refunded",
              )
            }
            className="h-11 rounded-lg border border-border px-3 text-xs font-semibold"
          >
            Mark refunded
          </button>
        )}
      </div>
    </li>
  );
}
