import { track } from "@/lib/analytics";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getTripFn } from "@/lib/trips.functions";
import { formatNGN } from "@/lib/format";
import { ChevronLeft, Loader2 } from "lucide-react";
import { fmtLagosDateTime, seatLabel, cutoffLabel, defaultLayout } from "@/lib/pilot.config";
import { CarSeatMap, SeatLegend } from "@/components/car-seat-map";
import { privatePage } from "@/lib/seo";

const search = z.object({ pax: z.number().default(1) });

export const Route = createFileRoute("/trip/$tripId/seats")({
  validateSearch: (s) => search.parse(s),
  head: () => privatePage("Pick your seats"),
  component: SeatsPage,
});

function SeatsPage() {
  const { tripId } = Route.useParams();
  const { pax } = Route.useSearch();
  const navigate = useNavigate();
  const get = useServerFn(getTripFn);
  const { data: trip, isLoading } = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => get({ data: { id: tripId } }),
  });
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => {
    if (!trip) return;
    track("departure_view", { trip: trip.id });
    // Booking step 1 of 3: the booking (seat picker) is open.
    track("booking_opened", { trip: trip.id, fare: trip.fare });
  }, [trip?.id]);

  if (isLoading) {
    return (
      <MobileShell>
        <MobileHeader title="Loading…" />
        <div className="grid h-32 place-items-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      </MobileShell>
    );
  }
  if (!trip) {
    return (
      <MobileShell>
        <MobileHeader title="Trip not found" />
        <div className="p-6 text-sm text-muted-foreground">
          This departure no longer exists.{" "}
          <Link to="/" className="text-primary">
            Search again
          </Link>
          .
        </div>
      </MobileShell>
    );
  }

  if (trip.closed) {
    return (
      <MobileShell>
        <MobileHeader title="Booking closed" />
        <div className="p-6 text-sm text-muted-foreground">
          Booking for this departure closed at {cutoffLabel()}.{" "}
          <Link to="/" className="text-primary">
            Pick another day
          </Link>
          .
        </div>
      </MobileShell>
    );
  }

  const cap = trip.capacity;
  const taken = trip.taken_seats;
  const layout = trip.layout ?? defaultLayout(cap);
  const small = cap <= 5 && layout.front === 1;

  const toggle = (n: number) => {
    if (taken.includes(n)) return;
    setPicked((p) =>
      p.includes(n) ? p.filter((x) => x !== n) : p.length >= pax ? [...p.slice(1), n] : [...p, n],
    );
  };

  const continueTo = () => {
    if (!picked.length) return;
    track("seat_selected", { trip: tripId, seats: picked.length });
    navigate({
      to: "/trip/$tripId/pay",
      params: { tripId },
      search: { seats: picked.join(",") } as never,
    });
  };

  return (
    <MobileShell>
      <MobileHeader
        title="Pick your seats"
        subtitle={`${trip.from} → ${trip.to} · ${fmtLagosDateTime(trip.depart_at)}`}
        right={
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-primary"
          >
            <ChevronLeft className="inline h-3 w-3" />
            Back
          </Link>
        }
      />
      <div className="space-y-5 px-4 py-4">
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{trip.park_name ?? "Jos Express"}</span>
            <span>
              {trip.vehicle_type ? `${trip.vehicle_type} · ` : ""}
              {cap} passenger seat{cap === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-5">
            <CarSeatMap
              capacity={cap}
              taken={taken}
              picked={picked}
              onToggle={toggle}
              layout={trip.layout}
            />
          </div>
          <p className="mt-4 text-center text-xs text-muted-foreground" aria-live="polite">
            {picked.length ? (
              <>
                You picked{" "}
                <b className="text-foreground">
                  {picked.map((n) => seatLabel(n, layout, cap)).join(", ")}
                </b>
              </>
            ) : (
              `Tap ${pax > 1 ? `${pax} seats` : "a seat"} to choose.${small || layout.front > 0 ? ` Seat${layout.front > 1 ? "s 1–" + layout.front + " are" : " 1 is"} up front beside the driver.` : ""}`
            )}
          </p>
          <div className="mt-4 border-t border-border pt-4">
            <SeatLegend />
          </div>
        </div>

        <div className="sticky bottom-24 rounded-2xl bg-card p-4 shadow-elevated">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">
                Total · {picked.length} of {pax} seats
              </p>
              <p className="font-display text-2xl font-bold text-primary">
                {formatNGN(trip.fare * picked.length)}
              </p>
            </div>
            <button
              onClick={continueTo}
              disabled={!picked.length}
              className="grid h-12 place-items-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
