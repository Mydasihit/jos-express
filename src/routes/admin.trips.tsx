import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRightLeft, Ban, Loader2, Lock, Pencil, Unlock, X } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import { CarSeatMap } from "@/components/car-seat-map";
import {
  adminCancelTripFn,
  adminEditTripFn,
  adminMoveBookingFn,
  adminSetSalesFn,
  adminTripDetailFn,
  adminTripsFn,
  adminUpdatePassengerFn,
  type AdminTrip,
  type TripBooking,
} from "@/lib/trips-admin.functions";
import {
  addDays,
  displayPhone,
  fmtLagosDay,
  fmtLagosTime,
  lagosToday,
  seatLabel,
} from "@/lib/pilot.config";
import { formatNGN } from "@/lib/format";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/trips")({
  head: () => privatePage("Departures"),
  component: TripsPage,
});

type Options = Awaited<ReturnType<typeof adminTripsFn>>;

/** ISO → Lagos "YYYY-MM-DD" and "HH:MM" for the date/time inputs. */
function lagosParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + 3_600_000).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}

function TripsPage() {
  const listFn = useServerFn(adminTripsFn);
  const [from, setFrom] = useState(lagosToday());
  const [to, setTo] = useState(addDays(lagosToday(), 13));
  const [routeId, setRouteId] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const key = ["admin", "trips", from, to, routeId, showCancelled];
  const { data, error, isLoading } = useQuery({
    queryKey: key,
    queryFn: () =>
      listFn({
        data: { from, to, routeId: routeId || undefined, includeCancelled: showCancelled },
      }),
  });

  const byDay = useMemo(() => {
    const m = new Map<string, AdminTrip[]>();
    for (const t of data?.trips ?? []) {
      const d = lagosParts(t.depart_at).date;
      m.set(d, [...(m.get(d) ?? []), t]);
    }
    return [...m.entries()];
  }, [data]);

  return (
    <>
      <PageHeader
        title="Departures"
        subtitle="Edit any departure, close sales, move passengers or cancel a trip."
        actions={
          <div className="flex gap-2">
            <Link
              to="/admin/timetable"
              className="rounded-xl border border-border px-3 py-2 text-sm font-semibold"
            >
              Timetable
            </Link>
            <Link
              to="/admin/departures"
              className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
            >
              Add departures
            </Link>
          </div>
        }
      />
      <div className="space-y-4 p-6">
        <div className="grid gap-3 rounded-2xl bg-card p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
          <FormField label="From">
            <input
              type="date"
              className="input"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </FormField>
          <FormField label="To">
            <input
              type="date"
              className="input"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
            />
          </FormField>
          <FormField label="Route">
            <select className="input" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
              <option value="">All routes</option>
              {(data?.routes ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.origin} → {r.destination}
                </option>
              ))}
            </select>
          </FormField>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => setShowCancelled(e.target.checked)}
            />
            Show cancelled
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
            Couldn't load departures: {(error as Error).message}. Try signing out and back in.
          </p>
        )}
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && !error && byDay.length === 0 && (
          <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground shadow-card">
            No departures in these dates. Add some from the{" "}
            <Link to="/admin/timetable" className="font-medium text-foreground underline">
              timetable
            </Link>{" "}
            or{" "}
            <Link to="/admin/departures" className="font-medium text-foreground underline">
              one by one
            </Link>
            .
          </p>
        )}

        {byDay.map(([day, trips]) => (
          <section key={day} className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {fmtLagosDay(trips[0].depart_at)}
            </h2>
            {trips.map((t) => (
              <div key={t.id} className="rounded-2xl bg-card shadow-card">
                <button
                  onClick={() => setOpenId(openId === t.id ? null : t.id)}
                  className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 p-4 text-left"
                  aria-expanded={openId === t.id}
                >
                  <span className="w-16 font-display text-lg font-bold">
                    {fmtLagosTime(t.depart_at)}
                  </span>
                  <span className="min-w-[140px] font-semibold">
                    {t.from} → {t.to}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t.vehicle_label ?? "No vehicle"} · {t.driver_name ?? "No driver"}
                  </span>
                  <span className="ml-auto text-sm tabular-nums">
                    <b>{t.seats_taken}</b>/{t.capacity} booked
                    {t.paid_seats !== t.seats_taken && (
                      <span className="text-muted-foreground"> ({t.paid_seats} paid)</span>
                    )}
                  </span>
                  <span className="text-sm">{formatNGN(t.fare)}</span>
                  <StatusPill
                    status={
                      t.status === "cancelled"
                        ? "Cancelled"
                        : t.status === "departed"
                          ? "Departed"
                          : t.status === "completed"
                            ? "Completed"
                            : t.sales_open
                              ? "On sale"
                              : "Sales closed"
                    }
                  />
                </button>
                {openId === t.id && data && (
                  <ManageTrip trip={t} options={data} onClose={() => setOpenId(null)} />
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function ManageTrip({
  trip,
  options,
  onClose,
}: {
  trip: AdminTrip;
  options: Options;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const editFn = useServerFn(adminEditTripFn);
  const salesFn = useServerFn(adminSetSalesFn);
  const cancelFn = useServerFn(adminCancelTripFn);
  const detailFn = useServerFn(adminTripDetailFn);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin", "trips"] });
    qc.invalidateQueries({ queryKey: ["admin", "trip-detail"] });
  };
  const detail = useQuery({
    queryKey: ["admin", "trip-detail", trip.id],
    queryFn: () => detailFn({ data: { tripId: trip.id } }),
  });
  const closed = ["cancelled", "departed", "completed"].includes(trip.status);

  const start = lagosParts(trip.depart_at);
  const initial = {
    date: start.date,
    time: start.time,
    fare: trip.fare,
    vehicleId: trip.vehicle_id ?? "",
    capacity: trip.capacity,
    driverId: trip.driver_id ?? "",
    parkId: trip.park_id ?? "",
    dropoffPoint: trip.dropoff_point ?? "",
    guaranteed: trip.guaranteed,
    status: trip.status as "scheduled" | "boarding" | "departed" | "completed",
    notify: true,
  };
  const [f, setF] = useState(initial);
  const [editing, setEditing] = useState(false);
  useEffect(() => setF(initial), [trip.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: () => {
      const departAt = `${f.date}T${f.time}:00+01:00`;
      const timeChanged = departAt !== `${initial.date}T${initial.time}:00+01:00`;
      return editFn({
        data: {
          tripId: trip.id,
          departAt: timeChanged ? departAt : undefined,
          fare: f.fare !== initial.fare ? f.fare : undefined,
          vehicleId: f.vehicleId !== initial.vehicleId ? f.vehicleId || null : undefined,
          capacity: !f.vehicleId && f.capacity !== initial.capacity ? f.capacity : undefined,
          driverId: f.driverId !== initial.driverId ? f.driverId || null : undefined,
          parkId: f.parkId !== initial.parkId ? f.parkId || null : undefined,
          dropoffPoint:
            f.dropoffPoint !== initial.dropoffPoint ? f.dropoffPoint || null : undefined,
          guaranteed: f.guaranteed !== initial.guaranteed ? f.guaranteed : undefined,
          status: f.status !== initial.status ? f.status : undefined,
          notify: f.notify,
        },
      });
    },
    onSuccess: (r) => {
      setEditing(false);
      refresh();
      toast.success(
        `Departure updated${r.notified ? `; ${r.notified} passenger${r.notified === 1 ? "" : "s"} emailed about the new time` : ""}`,
      );
    },
    onError: (e: Error) => toast.error(`Couldn't save: ${e.message}`),
  });
  const sales = useMutation({
    mutationFn: (open: boolean) => salesFn({ data: { tripId: trip.id, open } }),
    onSuccess: (r, open) => {
      refresh();
      toast.success(
        open
          ? r.stillClosed
            ? "Reopened, but the usual cut-off has already passed, so sales stay closed."
            : "Sales reopened"
          : "Sales closed",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const cancel = useMutation({
    mutationFn: (note: string) => cancelFn({ data: { tripId: trip.id, note } }),
    onSuccess: (r) => {
      refresh();
      onClose();
      toast.success(
        `Departure cancelled. ${r.cancelled} booking${r.cancelled === 1 ? "" : "s"} cancelled, ${r.emailed} emailed${r.refunds ? `, ${r.refunds} refund${r.refunds === 1 ? "" : "s"} due` : ""}.`,
      );
    },
    onError: (e: Error) => toast.error(`Couldn't cancel: ${e.message}`),
  });

  const active = (detail.data?.bookings ?? []).filter((b) =>
    ["reserved", "paid", "checked_in", "boarded"].includes(b.status),
  );

  return (
    <div className="space-y-5 border-t border-border p-4">
      <div className="flex flex-wrap gap-2">
        {!closed && (
          <button
            onClick={() => setEditing((e) => !e)}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
          >
            <Pencil className="h-3.5 w-3.5" /> {editing ? "Stop editing" : "Edit departure"}
          </button>
        )}
        {!closed && (
          <button
            disabled={sales.isPending}
            onClick={() => sales.mutate(!trip.sales_open)}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-60"
          >
            {trip.sales_open ? (
              <>
                <Lock className="h-3.5 w-3.5" /> Close sales now
              </>
            ) : (
              <>
                <Unlock className="h-3.5 w-3.5" /> Reopen sales
              </>
            )}
          </button>
        )}
        {!closed && (
          <button
            disabled={cancel.isPending}
            onClick={() => {
              const n = active.length;
              const note = window.prompt(
                `Cancel the ${fmtLagosTime(trip.depart_at)} ${trip.from} → ${trip.to} on ${fmtLagosDay(trip.depart_at)}?\n\n` +
                  `${n} active booking${n === 1 ? "" : "s"} will be cancelled and emailed; paid ones are flagged for a refund. This can't be undone.\n\n` +
                  "Optional reason (kept on each booking):",
                "",
              );
              if (note !== null) cancel.mutate(note);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-60"
          >
            <Ban className="h-3.5 w-3.5" /> Cancel departure
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Close"
          className="ml-auto rounded-lg p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="grid gap-3 rounded-xl border border-dashed border-primary/40 bg-primary-soft p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <FormField label="Date">
            <input
              type="date"
              className="input"
              value={f.date}
              onChange={(e) => setF({ ...f, date: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Time (Lagos)">
            <input
              type="time"
              className="input"
              value={f.time}
              onChange={(e) => setF({ ...f, time: e.target.value })}
              required
            />
          </FormField>
          <FormField
            label="Fare per seat (₦)"
            hint="New bookings only; existing passengers keep their price."
          >
            <input
              type="number"
              min={0}
              className="input"
              value={f.fare}
              onChange={(e) => setF({ ...f, fare: Number(e.target.value) || 0 })}
            />
          </FormField>
          <FormField label="Status">
            <select
              className="input"
              value={f.status}
              onChange={(e) => setF({ ...f, status: e.target.value as typeof f.status })}
            >
              <option value="scheduled">Scheduled</option>
              <option value="boarding">Boarding</option>
              <option value="departed">Departed</option>
              <option value="completed">Completed</option>
            </select>
          </FormField>
          <FormField label="Vehicle" hint="Sets the seat count.">
            <select
              className="input"
              value={f.vehicleId}
              onChange={(e) => {
                const v = options.vehicles.find((x) => x.id === e.target.value);
                setF({ ...f, vehicleId: e.target.value, capacity: v ? v.capacity : f.capacity });
              }}
            >
              <option value="">Not assigned</option>
              {options.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} · {v.type}, {v.capacity} seats
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Passenger seats">
            <input
              type="number"
              min={1}
              max={100}
              className="input"
              disabled={!!f.vehicleId}
              value={f.capacity}
              onChange={(e) => setF({ ...f, capacity: Number(e.target.value) || 1 })}
            />
          </FormField>
          <FormField label="Driver">
            <select
              className="input"
              value={f.driverId}
              onChange={(e) => setF({ ...f, driverId: e.target.value })}
            >
              <option value="">Not assigned</option>
              {options.drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name || "Unnamed driver"}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Park">
            <select
              className="input"
              value={f.parkId}
              onChange={(e) => setF({ ...f, parkId: e.target.value })}
            >
              <option value="">None</option>
              {options.parks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Drop-off point" className="sm:col-span-2">
            <input
              className="input"
              value={f.dropoffPoint}
              onChange={(e) => setF({ ...f, dropoffPoint: e.target.value })}
            />
          </FormField>
          <div className="grid content-end gap-2 text-sm sm:col-span-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={f.guaranteed}
                onChange={(e) => setF({ ...f, guaranteed: e.target.checked })}
              />
              Guaranteed departure (leaves even if not full)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={f.notify}
                onChange={(e) => setF({ ...f, notify: e.target.checked })}
              />
              Email booked passengers if the time changes
            </label>
          </div>
          <button
            className="rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2 lg:col-span-4"
            disabled={save.isPending}
          >
            {save.isPending ? "Saving…" : "Save departure"}
          </button>
        </form>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold">Bookings</h3>
        {detail.isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        {detail.error && (
          <p className="text-sm text-destructive">{(detail.error as Error).message}</p>
        )}
        {detail.data && detail.data.bookings.length === 0 && (
          <p className="text-sm text-muted-foreground">No bookings yet.</p>
        )}
        <div className="space-y-2">
          {detail.data?.bookings.map((b) => (
            <BookingRow
              key={b.id}
              booking={b}
              trip={trip}
              layout={detail.data!.layout}
              options={options}
              onChanged={refresh}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function BookingRow({
  booking: b,
  trip,
  layout,
  options,
  onChanged,
}: {
  booking: TripBooking;
  trip: AdminTrip;
  layout: { front: number; perRow: number } | null;
  options: Options;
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
        <StatusPill status={b.status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())} />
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
  trip: AdminTrip;
  options: Options;
  onDone: () => void;
}) {
  const listFn = useServerFn(adminTripsFn);
  const detailFn = useServerFn(adminTripDetailFn);
  const moveFn = useServerFn(adminMoveBookingFn);
  const start = lagosParts(trip.depart_at).date;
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
