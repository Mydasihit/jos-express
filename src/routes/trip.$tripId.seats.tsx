import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getTripFn } from "@/lib/trips.functions";
import { formatNGN } from "@/lib/format";
import { ChevronLeft, Loader2 } from "lucide-react";

const search = z.object({ pax: z.number().default(1) });

export const Route = createFileRoute("/trip/$tripId/seats")({
  validateSearch: (s) => search.parse(s),
  head: () => ({ meta: [{ title: "Pick your seats — Jos Express" }] }),
  component: SeatsPage,
});

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", hour12: false });
}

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

  if (isLoading) {
    return (
      <MobileShell>
        <MobileHeader title="Loading…" />
        <div className="grid h-32 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      </MobileShell>
    );
  }
  if (!trip) {
    return (
      <MobileShell>
        <MobileHeader title="Trip not found" />
        <div className="p-6 text-sm text-muted-foreground">
          This departure no longer exists. <Link to="/" className="text-primary">Search again</Link>.
        </div>
      </MobileShell>
    );
  }

  const cap = trip.capacity;
  const taken = trip.taken_seats;

  const toggle = (n: number) => {
    if (taken.includes(n)) return;
    setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : p.length >= pax ? [...p.slice(1), n] : [...p, n]));
  };

  const continueTo = () => {
    if (!picked.length) return;
    navigate({ to: "/trip/$tripId/pay", params: { tripId }, search: { seats: picked.join(",") } as never });
  };

  const rows: number[][] = [];
  let n = 1;
  while (n <= cap) {
    const row: number[] = [];
    for (let i = 0; i < 4 && n <= cap; i++, n++) row.push(n);
    rows.push(row);
  }

  return (
    <MobileShell>
      <MobileHeader
        title="Pick your seats"
        subtitle={`${trip.from} → ${trip.to} · ${formatTime(trip.depart_at)}`}
        right={
          <Link to="/" className="text-xs font-semibold text-primary">
            <ChevronLeft className="inline h-3 w-3" />Back
          </Link>
        }
      />
      <div className="space-y-5 px-4 py-4">
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{trip.park_name ?? "Jos Express"}</span>
            <span>{trip.capacity}-seater</span>
          </div>
          <div className="mt-4 rounded-2xl border-2 border-dashed border-border p-4">
            <div className="mb-3 flex items-start">
              <div className="grid h-9 w-12 place-items-center rounded-md bg-muted text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Driver</div>
              <div className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Front</div>
            </div>
            <div className="space-y-2">
              {rows.map((row, ri) => (
                <div key={ri} className="grid grid-cols-4 gap-2">
                  {row.map((s) => {
                    const isTaken = taken.includes(s);
                    const isPicked = picked.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggle(s)}
                        disabled={isTaken}
                        className={`grid h-12 place-items-center rounded-xl text-sm font-semibold transition ${
                          isTaken
                            ? "cursor-not-allowed bg-muted text-muted-foreground line-through"
                            : isPicked
                              ? "bg-primary text-primary-foreground shadow-card"
                              : "bg-primary-soft text-primary hover:bg-primary-soft/70"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
            <Legend cls="bg-primary-soft" label="Available" />
            <Legend cls="bg-primary" label="Selected" />
            <Legend cls="bg-muted" label="Taken" />
          </div>
        </div>

        <div className="sticky bottom-24 rounded-2xl bg-card p-4 shadow-elevated">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total · {picked.length} of {pax} seats</p>
              <p className="font-display text-2xl font-bold text-primary">{formatNGN(trip.fare * picked.length)}</p>
            </div>
            <button onClick={continueTo} disabled={!picked.length} className="grid h-12 place-items-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              Continue
            </button>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${cls}`} />{label}</span>;
}