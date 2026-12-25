// One booking with its passengers and every admin action on it: payment,
// boarding, cancel, refund, move and passenger edits. Used on the Bookings
// and Departures pages.

import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRightLeft, MessageCircle } from "lucide-react";
import { StatusPill } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import { CarSeatMap } from "@/components/car-seat-map";
import {
  adminMoveBookingFn,
  adminTripDetailFn,
  adminTripsFn,
  adminUpdatePassengerFn,
  type TripBooking,
} from "@/lib/trips-admin.functions";
import { adminBookingActionFn } from "@/lib/pilot.functions";
import { adminCheckPaymentFn } from "@/lib/bookings-admin.functions";
import {
  addDays,
  displayPhone,
  fmtLagosDay,
  fmtLagosTime,
  seatLabel,
  waLink,
} from "@/lib/pilot.config";
import { formatNGN } from "@/lib/format";

export type CardBooking = TripBooking & { cancel_reason?: string | null };
type CardTrip = { id: string; route_id: string; depart_at: string; capacity: number };
type CardOptions = { routes: Array<{ id: string; origin: string; destination: string }> };

const STATUS_LABELS: Record<string, string> = {
  reserved: "Not paid",
  paid: "Paid",
  checked_in: "Checked In",
  boarded: "Boarded",
  completed: "Completed",
  no_show: "No show",
  cancelled: "Cancelled",
  refunded: "Refunded",
};
export const bookingStatusLabel = (s: string) => STATUS_LABELS[s] ?? s;

/** ISO → Lagos "YYYY-MM-DD". */
const lagosDate = (iso: string) =>
  new Date(new Date(iso).getTime() + 3_600_000).toISOString().slice(0, 10);

type Action = "confirm_paid" | "mark_boarded" | "mark_no_show" | "cancel" | "mark_refunded";

function BookingActions({
  booking: b,
  onChanged,
}: {
  booking: CardBooking;
  onChanged: () => void;
}) {
  const actFn = useServerFn(adminBookingActionFn);
  const checkFn = useServerFn(adminCheckPaymentFn);
  const act = useMutation({
    mutationFn: (action: Action) => actFn({ data: { bookingId: b.id, action } }),
    onSuccess: () => {
      onChanged();
      toast.success(`${b.reference} updated`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const check = useMutation({
    mutationFn: () => checkFn({ data: { reference: b.reference } }),
    onSuccess: (r) => {
      onChanged();
      if (r.paid) toast.success(`Paystack has the payment. ${b.reference}: ${r.message}`);
      else toast.info(r.message);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const lateTransfer = b.status === "cancelled" && b.cancel_reason === "payment_timeout";
  const paid = b.status === "paid" || b.status === "checked_in";
  const firstName = (b.contact_name ?? "").split(" ")[0];
  const busy = act.isPending || check.isPending;
  const button = (label: string, action: Action, ask?: string, danger?: boolean) => (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        if (!ask || window.confirm(ask)) act.mutate(action);
      }}
      className={`rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-60 ${danger ? "border-destructive/40 text-destructive hover:bg-destructive/10" : "border-border hover:bg-muted"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {(b.status === "reserved" || lateTransfer) && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => check.mutate()}
            className="rounded-lg bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60"
          >
            {check.isPending ? "Checking…" : "Check Paystack"}
          </button>
          {button(
            "Mark paid",
            "confirm_paid",
            `Only do this if you have seen the money. Mark ${b.reference} (${formatNGN(b.total)}) as paid by bank transfer?`,
          )}
        </>
      )}
      {paid && button("Boarded", "mark_boarded")}
      {paid &&
        button(
          "No-show",
          "mark_no_show",
          `Mark ${b.reference} as a no-show? The fare is not refunded.`,
        )}
      {b.refund_due &&
        button(
          "Mark refunded",
          "mark_refunded",
          `Only after you have sent the money. Mark ${formatNGN(b.total)} refunded for ${b.reference}?`,
        )}
      {(b.status === "reserved" || paid) &&
        button(
          "Cancel booking",
          "cancel",
          `Cancel ${b.reference}? The passenger is emailed${paid ? " and a refund is flagged" : ""}.`,
          true,
        )}
      {b.contact_phone && (
        <a
          href={waLink(
            b.contact_phone,
            `Hi ${firstName}, this is Jos Express about your booking ${b.reference}. `,
          )}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted"
        >
          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
        </a>
      )}
    </div>
  );
}
export function BookingCard({
  booking: b,
  trip,
  layout,
  options,
  onChanged,
}: {
  booking: TripBooking;
  trip: CardTrip;
  layout: { front: number; perRow: number } | null;
  options: CardOptions;
  onChanged: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const canMove = ["reserved", "paid", "checked_in"].includes(b.status);
  return (
    <div className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          to="/booking/$ref"
          params={{ ref: b.reference }}
          className="font-mono font-semibold underline"
          target="_blank"
        >
          {b.reference}
        </Link>
        <StatusPill status={bookingStatusLabel(b.status)} />
        <span className="text-muted-foreground">
          {b.contact_name} · {b.contact_phone ? displayPhone(b.contact_phone) : "no phone"}
          {b.contact_email ? ` · ${b.contact_email}` : ""}
        </span>
        <span className="ml-auto">{formatNGN(b.total)}</span>
        {b.refund_due && <StatusPill status="Refund due" />}
        {canMove && (
          <button
            onClick={() => setMoving((m) => !m)}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" /> {moving ? "Cancel move" : "Move"}
          </button>
        )}
      </div>
      <BookingActions booking={b} onChanged={onChanged} />
      <ul className="mt-2 space-y-1">
        {b.passengers.map((p) => (
          <PassengerLine
            key={p.id}
            p={p}
            label={seatLabel(p.seat_no, layout, trip.capacity)}
            editable={canMove}
            onChanged={onChanged}
          />
        ))}
      </ul>
      {moving && (
        <MoveBooking
          booking={b}
          trip={trip}
          options={options}
          onDone={() => {
            setMoving(false);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function PassengerLine({
  p,
  label,
  editable,
  onChanged,
}: {
  p: TripBooking["passengers"][number];
  label: string;
  editable: boolean;
  onChanged: () => void;
}) {
  const fn = useServerFn(adminUpdatePassengerFn);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(p.full_name);
  const [phone, setPhone] = useState(p.phone ? displayPhone(p.phone) : "");
  const save = useMutation({
    mutationFn: () =>
      fn({ data: { passengerId: p.id, fullName: name, phone: phone || undefined } }),
    onSuccess: () => {
      setEdit(false);
      onChanged();
      toast.success("Passenger updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (edit)
    return (
      <li className="flex flex-wrap items-end gap-2">
        <span className="w-32 text-xs text-muted-foreground">{label}</span>
        <input
          className="input h-8 w-48"
          aria-label="Passenger name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="input h-8 w-40"
          aria-label="Passenger phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="rounded-lg bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground"
        >
          Save
        </button>
        <button onClick={() => setEdit(false)} className="text-xs text-muted-foreground underline">
          Cancel
        </button>
      </li>
    );
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="w-32 text-xs text-muted-foreground">{label}</span>
      <span>{p.full_name}</span>
      {p.phone && <span className="text-muted-foreground">{displayPhone(p.phone)}</span>}
      {editable && (
        <button onClick={() => setEdit(true)} className="text-xs text-muted-foreground underline">
          Edit
        </button>
      )}
    </li>
  );
}

function MoveBooking({
  booking: b,
  trip,
  options,
  onDone,
}: {
  booking: TripBooking;
  trip: CardTrip;
  options: CardOptions;
  onDone: () => void;
}) {
  const listFn = useServerFn(adminTripsFn);
  const detailFn = useServerFn(adminTripDetailFn);
  const moveFn = useServerFn(adminMoveBookingFn);
  const start = lagosDate(trip.depart_at);
  // Same route by default, the two weeks around this departure.
  const [routeId, setRouteId] = useState(trip.route_id);
  const targets = useQuery({
    queryKey: ["admin", "move-targets", routeId, start],
    queryFn: () => listFn({ data: { from: addDays(start, -3), to: addDays(start, 14), routeId } }),
  });
  const [toId, setToId] = useState("");
  const [seats, setSeats] = useState<number[]>([]);
  const [notify, setNotify] = useState(true);
  const target = useQuery({
    queryKey: ["admin", "trip-detail", toId],
    queryFn: () => detailFn({ data: { tripId: toId } }),
    enabled: !!toId,
  });
  const need = b.seats.length;
  const move = useMutation({
    mutationFn: () => moveFn({ data: { bookingId: b.id, toTripId: toId, seats, notify } }),
    onSuccess: (r) => {
      toast.success(`Booking moved${r.notified ? " and the passenger emailed" : ""}`);
      onDone();
    },
    onError: (e: Error) => toast.error(`Couldn't move: ${e.message}`),
  });
  const choices = (targets.data?.trips ?? []).filter(
    (t) =>
      t.id !== trip.id &&
      t.sales_open !== undefined &&
      ["scheduled", "boarding"].includes(t.status),
  );
  return (
    <div className="mt-3 grid gap-3 rounded-xl bg-muted/50 p-3 lg:grid-cols-[1fr_auto]">
      <div className="grid content-start gap-3">
        <FormField label="Route">
          <select
            className="input"
            value={routeId}
            onChange={(e) => {
              setRouteId(e.target.value);
              setToId("");
              setSeats([]);
            }}
          >
            {options.routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.origin} → {r.destination}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Move to departure">
          <select
            className="input"
            value={toId}
            onChange={(e) => {
              setToId(e.target.value);
              setSeats([]);
            }}
          >
            <option value="">Choose…</option>
            {choices.map((t) => (
              <option key={t.id} value={t.id} disabled={t.capacity - t.seats_taken < need}>
                {fmtLagosDay(t.depart_at)} {fmtLagosTime(t.depart_at)} ·{" "}
                {t.capacity - t.seats_taken} free
              </option>
            ))}
          </select>
        </FormField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          Email the passenger about the move
        </label>
        <p className="text-xs text-muted-foreground">
          Pick {need} seat{need === 1 ? "" : "s"}. The price paid stays the same.
        </p>
        <button
          disabled={!toId || seats.length !== need || move.isPending}
          onClick={() => move.mutate()}
          className="rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {move.isPending ? "Moving…" : `Move ${b.reference}`}
        </button>
      </div>
      {toId && target.data && (
        <div className="scale-90">
          <CarSeatMap
            capacity={target.data.capacity}
            taken={target.data.taken}
            picked={seats}
            layout={target.data.layout}
            onToggle={(n) =>
              setSeats((s) =>
                s.includes(n)
                  ? s.filter((x) => x !== n)
                  : s.length >= need
                    ? [...s.slice(1), n]
                    : [...s, n],
              )
            }
          />
        </div>
      )}
    </div>
  );
}
