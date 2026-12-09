import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getPublicBookingFn } from "@/lib/pilot.functions";
import { getRememberedTickets } from "@/lib/pilot-browser";
import { formatNGN } from "@/lib/format";
import { fmtLagosDateTime } from "@/lib/pilot.config";
import { Ticket, ArrowRight, Search } from "lucide-react";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/tickets")({
  head: () => privatePage("My tickets"),
  component: TicketsPage,
});

const LABEL: Record<string, string> = {
  reserved: "Awaiting payment",
  paid: "Confirmed",
  checked_in: "Checked in",
  boarded: "Boarded",
  completed: "Completed",
  no_show: "Missed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

function TicketsPage() {
  const navigate = useNavigate();
  const get = useServerFn(getPublicBookingFn);
  const [refs, setRefs] = useState<string[]>([]);
  const [lookup, setLookup] = useState("");
  useEffect(() => setRefs(getRememberedTickets()), []);

  const results = useQueries({
    queries: refs.map((reference) => ({
      queryKey: ["public-booking", reference],
      queryFn: () => get({ data: { reference } }),
    })),
  });

  const find = (e: React.FormEvent) => {
    e.preventDefault();
    const r = lookup.trim().toUpperCase();
    if (r) navigate({ to: "/booking/$ref", params: { ref: r } });
  };

  return (
    <MobileShell>
      <MobileHeader title="My tickets" subtitle="Bookings made on this phone" />
      <div className="space-y-3 px-4 py-4">
        <form onSubmit={find} className="flex gap-2 rounded-2xl bg-card p-3 shadow-card">
          <input
            className="input flex-1"
            placeholder="Booking reference, e.g. JX-7K2M9P"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            aria-label="Booking reference"
          />
          <button
            type="submit"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"
            aria-label="Find ticket"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        {refs.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <Ticket className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No tickets on this phone yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Booked on another phone? Enter your reference above.
            </p>
            <Link
              to="/"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
            >
              Find departures
            </Link>
          </div>
        )}

        {results.map((q, i) => {
          const b = q.data;
          if (!b) return null;
          return (
            <Link
              key={refs[i]}
              to="/booking/$ref"
              params={{ ref: b.reference }}
              className="block rounded-2xl bg-card p-4 shadow-card active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {LABEL[b.status] ?? b.status} · {b.reference}
                  </p>
                  <p className="mt-1 font-display text-lg font-bold">
                    {b.trip.from} → {b.trip.to}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {fmtLagosDateTime(b.trip.depart_at)} · Seat {b.seats.join(", ")}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-base font-bold text-primary">
                    {formatNGN(b.total)}
                  </p>
                  <ArrowRight className="ml-auto mt-2 h-4 w-4 text-muted-foreground" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </MobileShell>
  );
}
