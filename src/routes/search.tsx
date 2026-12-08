import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { searchTripsFn, type SearchedTrip } from "@/lib/trips.functions";
import { formatNGN } from "@/lib/format";
import { ArrowRight, Clock, Loader2 } from "lucide-react";

const searchSchema = z.object({
  from: z.string().default("Jos"),
  to: z.string().default("Abuja"),
  date: z.string().default(new Date().toISOString().slice(0, 10)),
  pax: z.number().default(1),
});

export const Route = createFileRoute("/search")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({ meta: [{ title: "Search trips — Jos Express" }] }),
  component: SearchPage,
});

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function SearchPage() {
  const { from, to, date, pax } = Route.useSearch();
  const navigate = useNavigate();
  const search = useServerFn(searchTripsFn);
  const { data, isLoading, error } = useQuery({
    queryKey: ["trips", from, to, date],
    queryFn: () => search({ data: { from, to, date } }),
  });

  return (
    <MobileShell>
      <MobileHeader title={`${from} → ${to}`} subtitle={`${new Date(date).toDateString()} · ${pax} seat${pax > 1 ? "s" : ""}`} />
      <div className="space-y-3 px-4 py-4">
        {isLoading && (
          <div className="grid h-32 place-items-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Couldn't load trips. Please try again.
          </div>
        )}
        {data && data.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="text-sm font-medium">No departures on this date.</p>
            <p className="mt-1 text-xs text-muted-foreground">Try Jos ⇄ Abuja, or pick another day.</p>
            <Link to="/" className="mt-4 inline-block text-sm font-semibold text-primary">Change search</Link>
          </div>
        )}
        {data?.map((t: SearchedTrip) => {
          const available = t.capacity - t.seats_taken;
          const arrive = t.arrive_at ? formatTime(t.arrive_at) : "—";
          return (
            <button
              key={t.id}
              onClick={() => navigate({ to: "/trip/$tripId/seats", params: { tripId: t.id }, search: { pax } as never })}
              className="block w-full rounded-2xl bg-card p-4 text-left shadow-card active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-xl font-bold">{formatTime(t.depart_at)}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-display text-xl font-bold">{arrive}</span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" /> {t.park_name ?? "Jos Express"} · {t.capacity}-seater
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-xl font-bold text-primary">{formatNGN(t.fare)}</p>
                  <p className="text-[11px] text-muted-foreground">per seat · all-in</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs">
                <span className="text-muted-foreground">Verified park · QR ticket</span>
                <span className="flex items-center gap-1 font-semibold text-primary">
                  {available} seats left <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </MobileShell>
  );
}