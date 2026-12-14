import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { searchTripsFn, type SearchedTrip } from "@/lib/trips.functions";
import { formatNGN } from "@/lib/format";
import {
  RULES,
  addDays,
  fmtLagosTime,
  lagosToday,
  cutoffLabel,
  clockLabel,
} from "@/lib/pilot.config";
import { ArrowRight, Clock, Loader2, MapPin, ShieldCheck, Users } from "lucide-react";
import { privatePage } from "@/lib/seo";

const searchSchema = z.object({
  from: z.string().default("Jos"),
  to: z.string().default("Abuja"),
  // A function default, so "today" is worked out per request, not once at load.
  date: z.string().default(() => lagosToday()),
  pax: z.number().default(1),
});

export const Route = createFileRoute("/search")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => privatePage("Departures"),
  component: SearchPage,
});

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

function SearchPage() {
  const { from, to, date, pax } = Route.useSearch();
  const navigate = useNavigate();
  const search = useServerFn(searchTripsFn);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["trips", from, to, date],
    queryFn: () => search({ data: { from, to, date } }),
  });
  const nextDay = addDays(date, 1);

  return (
    <MobileShell>
      <MobileHeader
        title={`${from} → ${to}`}
        subtitle={`${dayLabel(date)} · ${pax} seat${pax > 1 ? "s" : ""}`}
        right={
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-primary"
          >
            Change
          </Link>
        }
      />
      <div className="space-y-3 px-4 py-4">
        {isLoading && (
          <div className="grid h-32 place-items-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Couldn't load departures. Check your connection and try again.
            <button onClick={() => refetch()} className="mt-2 block font-semibold underline">
              Retry
            </button>
          </div>
        )}
        {data && data.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="text-sm font-medium">No departures on this date.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try the next day, or message us on WhatsApp.
            </p>
            <Link
              to="/search"
              search={{ from, to, date: nextDay, pax } as never}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              See {dayLabel(nextDay)}
            </Link>
          </div>
        )}
        {data?.map((t: SearchedTrip) => {
          const available = Math.max(0, t.capacity - t.seats_taken);
          const full = available < pax;
          const disabled = t.closed || full;
          return (
            <button
              key={t.id}
              disabled={disabled}
              onClick={() =>
                navigate({
                  to: "/trip/$tripId/seats",
                  params: { tripId: t.id },
                  search: { pax } as never,
                })
              }
              className="block w-full rounded-2xl bg-card p-4 text-left shadow-card active:scale-[0.99] disabled:opacity-60"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-2xl font-bold">{fmtLagosTime(t.depart_at)}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users className="h-3 w-3 shrink-0" />{" "}
                    {t.vehicle_type
                      ? `${t.vehicle_type} · ${t.capacity} passengers`
                      : t.capacity === 4
                        ? "5-seater · 4 passengers"
                        : `${t.capacity} passengers`}{" "}
                    · {t.park_name ?? "Jos Express"}
                  </p>
                  {t.dropoff_point && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3 shrink-0" /> Drops at {t.dropoff_point}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-xl font-bold text-primary">{formatNGN(t.fare)}</p>
                  <p className="text-[11px] text-muted-foreground">per seat · all-in</p>
                </div>
              </div>
              <div className="mt-3 rounded-xl bg-primary-soft px-3 py-2 text-xs text-primary">
                {t.guaranteed ? (
                  <span className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5" /> Guaranteed departure: leaves by{" "}
                    {fmtLagosTime(
                      new Date(
                        new Date(t.depart_at).getTime() + RULES.departureWindowMinutes * 60_000,
                      ).toISOString(),
                    )}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Clock className="h-3.5 w-3.5" /> Priority boarding: car leaves when full
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs">
                <span className="text-muted-foreground">
                  {t.closed
                    ? `Booking closed (${clockLabel(RULES.cutoffTime)} cut-off)`
                    : `Book by ${cutoffLabel()}`}
                </span>
                <span className="flex items-center gap-1 font-semibold text-primary">
                  {t.closed
                    ? "Closed"
                    : full
                      ? available === 0
                        ? "Full"
                        : `Only ${available} left`
                      : `${available} seat${available === 1 ? "" : "s"} left`}
                  {!disabled && <ArrowRight className="h-3 w-3" />}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </MobileShell>
  );
}
