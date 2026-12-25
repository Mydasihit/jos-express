import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/role-shell";
import { FormField } from "@/components/form-field";
import { BookingCard } from "@/components/admin/booking-card";
import { adminBookingsFn } from "@/lib/bookings-admin.functions";
import { fmtLagosDay, fmtLagosTime } from "@/lib/pilot.config";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/admin/bookings")({
  head: () => privatePage("Bookings"),
  component: BookingsPage,
});

const STATUSES = [
  ["", "All bookings"],
  ["reserved", "Not paid"],
  ["paid", "Paid"],
  ["checked_in", "Checked in"],
  ["boarded", "Boarded"],
  ["completed", "Completed"],
  ["no_show", "No show"],
  ["cancelled", "Cancelled"],
  ["refund_due", "Refund due"],
  ["refunded", "Refunded"],
] as const;

type Status = Exclude<(typeof STATUSES)[number][0], "">;

function BookingsPage() {
  const qc = useQueryClient();
  const list = useServerFn(adminBookingsFn);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [routeId, setRouteId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(50);

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error, isLoading } = useQuery({
    queryKey: ["admin", "bookings", q, status, routeId, from, to, limit],
    queryFn: () =>
      list({
        data: {
          q: q || undefined,
          status: status || undefined,
          routeId: routeId || undefined,
          from: from || undefined,
          to: to || undefined,
          limit,
        },
      }),
    placeholderData: keepPreviousData,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
    qc.invalidateQueries({ queryKey: ["admin", "trips"] });
    qc.invalidateQueries({ queryKey: ["admin", "trip-detail"] });
  };
  const bookings = data?.bookings ?? [];

  return (
    <>
      <PageHeader
        title="Bookings"
        subtitle="Find any booking, check its payment, and manage it. Newest first."
      />
      <div className="space-y-4 p-6">
        <div className="grid gap-3 rounded-2xl bg-card p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
          <FormField label="Search">
            <input
              type="search"
              className="input"
              placeholder="Reference, name, phone or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </FormField>
          <FormField label="Status">
            <select
              className="input"
              value={status}
              onChange={(e) => setStatus(e.target.value as Status | "")}
            >
              {STATUSES.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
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
          <FormField label="Travel date from">
            <input
              type="date"
              className="input"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </FormField>
          <FormField label="Travel date to">
            <input
              type="date"
              className="input"
              min={from}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </FormField>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
            Couldn't load bookings: {(error as Error).message}. Try signing out and back in.
          </p>
        )}
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {data && (
          <p className="text-xs text-muted-foreground">
            {data.total} booking{data.total === 1 ? "" : "s"}
            {data.total > bookings.length ? `, showing ${bookings.length}` : ""}
          </p>
        )}

        {bookings.map((b) => (
          <section key={b.id} className="rounded-2xl bg-card p-3 shadow-card">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {b.trip.from} → {b.trip.to} · {fmtLagosDay(b.trip.depart_at)},{" "}
              {fmtLagosTime(b.trip.depart_at)}
              <span className="font-normal normal-case">
                {" "}
                · booked {fmtLagosDay(b.created_at)}, {fmtLagosTime(b.created_at)}
                {b.paid_at
                  ? ` · paid ${fmtLagosDay(b.paid_at)} (${(b.payment_method ?? "").replace(/_/g, " ")})`
                  : ""}
              </span>
            </h2>
            <BookingCard
              booking={b}
              trip={b.trip}
              layout={b.layout}
              options={{ routes: data!.routes }}
              onChanged={refresh}
            />
          </section>
        ))}

        {data && bookings.length === 0 && (
          <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground shadow-card">
            No bookings match.
          </p>
        )}
        {data && data.total > bookings.length && limit < 500 && (
          <button
            onClick={() => setLimit((l) => Math.min(500, l + 50))}
            className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
          >
            Show more
          </button>
        )}
      </div>
    </>
  );
}
