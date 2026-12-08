import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getTripFn } from "@/lib/trips.functions";
import { createBookingFn } from "@/lib/bookings.functions";
import { formatNGN } from "@/lib/format";
import { useAuth } from "@/hooks/use-auth";
import { requireOnline } from "@/pwa/require-online";
import { Loader2, MapPin } from "lucide-react";

const search = z.object({ seats: z.string().default("") });

export const Route = createFileRoute("/trip/$tripId/pay")({
  validateSearch: (s) => search.parse(s),
  head: () => ({ meta: [{ title: "Confirm reservation — Jos Express" }] }),
  component: PayPage,
});

function PayPage() {
  const { tripId } = Route.useParams();
  const { seats } = Route.useSearch();
  const navigate = useNavigate();
  const auth = useAuth();
  const get = useServerFn(getTripFn);
  const create = useServerFn(createBookingFn);

  const { data: trip } = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => get({ data: { id: tripId } }),
  });

  const seatNums: number[] = seats
    .split(",")
    .map((s: string) => Number(s))
    .filter((n: number) => Number.isFinite(n) && n > 0);
  type Pax = { name: string; phone: string };
  const [passengers, setPassengers] = useState<Pax[]>(() => seatNums.map(() => ({ name: "", phone: "" })));

  // Gate: send to /auth if not signed in. Preserve where we came from in sessionStorage.
  useEffect(() => {
    if (!auth.loading && !auth.user) {
      sessionStorage.setItem("jos.afterAuth", window.location.pathname + window.location.search);
      navigate({ to: "/auth" });
    }
  }, [auth.loading, auth.user, navigate]);

  const mutation = useMutation({
    mutationFn: () =>
      create({
        data: {
          tripId,
          seats: seatNums,
          passengers: passengers.map((p, i) => ({
            name: p.name || auth.user?.user_metadata?.full_name || `Passenger ${i + 1}`,
            phone: p.phone || auth.user?.user_metadata?.phone || "+234 800 000 0000",
          })),
        },
      }),
    onSuccess: ({ reference }) => {
      navigate({ to: "/booking/$ref", params: { ref: reference } });
    },
  });

  if (!trip) {
    return (
      <MobileShell>
        <MobileHeader title="Loading checkout…" />
        <div className="grid h-32 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      </MobileShell>
    );
  }

  const total = trip.fare * seatNums.length;
  const pay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOnline({ action: "confirm your booking and pay", retry: () => mutation.mutate() })) return;
    mutation.mutate();
  };

  return (
    <MobileShell>
      <MobileHeader title="Confirm reservation" subtitle={`${trip.from} → ${trip.to}`} />
      <form onSubmit={pay} className="space-y-4 px-4 py-4">
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h3 className="font-display text-sm font-bold">Passenger details</h3>
          <div className="mt-3 space-y-3">
            {passengers.map((p, i) => (
              <div key={i} className="rounded-xl border border-border p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Seat {seatNums[i]}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input className="input" placeholder="Full name" value={p.name} onChange={(e) => setPassengers((arr) => arr.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <input className="input" placeholder="Phone" value={p.phone} onChange={(e) => setPassengers((arr) => arr.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-primary-soft p-4 text-sm">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <p className="font-display text-sm font-semibold text-primary">Pay at the park</p>
              <p className="mt-1 text-xs text-primary/80">
                Reserve your seat now and pay {formatNGN(total)} in cash at{" "}
                {trip.park_name ?? "the departure park"} before boarding. Bring your QR ticket.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h3 className="font-display text-sm font-bold">Summary</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <Row k="Departure" v={new Date(trip.depart_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })} />
            <Row k="Seats" v={seatNums.join(", ")} />
            <Row k={`Fare × ${seatNums.length}`} v={formatNGN(total)} />
            <div className="my-2 h-px bg-border" />
            <Row k="Payable at park" v={formatNGN(total)} bold />
          </dl>
        </div>

        {mutation.isError && (
          <p className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive">
            {(mutation.error as Error).message}
          </p>
        )}

        <button type="submit" disabled={mutation.isPending} className="grid h-14 w-full place-items-center rounded-2xl bg-primary text-base font-semibold text-primary-foreground shadow-card disabled:opacity-60">
          {mutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : `Reserve seat${seatNums.length > 1 ? "s" : ""}`}
        </button>
        <Link to="/" className="block text-center text-xs text-muted-foreground">Cancel</Link>
      </form>
    </MobileShell>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt className={bold ? "font-semibold" : "text-muted-foreground"}>{k}</dt>
      <dd className={bold ? "font-display text-base font-bold text-primary" : "font-medium"}>{v}</dd>
    </div>
  );
}