import { useStaffRules } from "@/lib/use-staff-rules";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/role-shell";
import { getStaffTodayFn } from "@/lib/dashboards.functions";
import { createWalkinBookingFn } from "@/lib/bookings.functions";
import { formatNGN, formatTime, todayIso } from "@/lib/format";
import { CheckCircle2 } from "lucide-react";
import { RULES } from "@/lib/pilot.config";

export const Route = createFileRoute("/staff/walkin")({
  component: StaffWalkIn,
});

function StaffWalkIn() {
  useStaffRules();
  const fetchToday = useServerFn(getStaffTodayFn);
  const create = useServerFn(createWalkinBookingFn);
  const { data: trips = [] } = useQuery({
    queryKey: ["staff", "today", todayIso()],
    queryFn: () => fetchToday(),
  });
  const [tripId, setTripId] = useState<string>("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [seat, setSeat] = useState(1);
  const [offer, setOffer] = useState(false); // empty-seat offer price
  const [ref, setRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const effectiveTripId = tripId || trips[0]?.id || "";
  const trip = trips.find((t) => t.id === effectiveTripId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip) return;
    setBusy(true);
    setError(null);
    try {
      const res = await create({
        data: {
          tripId: trip.id,
          seats: [seat],
          passengers: [{ name, phone }],
          farePerSeat: offer ? Math.min(RULES.seatCost, trip.fare) : undefined,
        },
      });
      setRef(res.reference);
      setName("");
      setPhone("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create booking");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Walk-in booking" subtitle="Issue a ticket to a passenger at the counter" />
      <div className="space-y-6 p-6">
        <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-card p-5 shadow-card">
            <h3 className="font-display text-sm font-bold">Departure</h3>
            <select
              className="input mt-3"
              value={effectiveTripId}
              onChange={(e) => setTripId(e.target.value)}
            >
              {trips.length === 0 && <option value="">No departures scheduled today</option>}
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {formatTime(t.depart_at)} · {t.from} → {t.to} · {formatNGN(t.fare)}
                </option>
              ))}
            </select>
            {trip && (
              <dl className="mt-4 space-y-1 text-sm">
                <Row k="Park" v={trip.park_name ?? "—"} />
                <Row k="Status" v={trip.status} />
                <Row k="Available" v={`${trip.capacity - trip.seats_taken} of ${trip.capacity}`} />
              </dl>
            )}
          </div>
          <div className="rounded-2xl bg-card p-5 shadow-card">
            <h3 className="font-display text-sm font-bold">Passenger</h3>
            <div className="mt-3 space-y-3">
              <input
                className="input"
                placeholder="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Phone (optional), e.g. 0803 123 4567"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <input
                className="input"
                type="number"
                min={1}
                max={trip?.capacity || 14}
                placeholder="Seat"
                value={seat}
                onChange={(e) => setSeat(parseInt(e.target.value) || 1)}
              />
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={offer}
                  onChange={(e) => setOffer(e.target.checked)}
                />
                Empty-seat offer ({formatNGN(RULES.seatCost)} instead of full fare)
              </label>
            </div>
            <button
              type="submit"
              disabled={busy || !trip}
              className="mt-4 min-h-12 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy
                ? "Confirming…"
                : `Confirm cash payment ${trip ? formatNGN(offer ? Math.min(RULES.seatCost, trip.fare) : trip.fare) : ""}`}
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}
        {ref && (
          <div className="flex items-center gap-3 rounded-2xl border border-success/40 bg-success/10 p-4 text-sm">
            <CheckCircle2 className="h-5 w-5 text-success" />
            <span>
              Booked <strong className="font-mono">{ref}</strong> — hand the printed reference to
              the passenger.
            </span>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}
