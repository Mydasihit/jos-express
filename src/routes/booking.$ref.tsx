import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getBookingByRefFn, cancelBookingFn } from "@/lib/bookings.functions";
import { formatNGN } from "@/lib/format";
import { useAuth } from "@/hooks/use-auth";
import { requireOnline } from "@/pwa/require-online";
import { canQueueWhileOffline, notifyQueuedForSync, isOfflineError } from "@/pwa/background-sync";
import { CheckCircle2, QrCode, MapPin, Bus, X, Loader2 } from "lucide-react";

export const Route = createFileRoute("/booking/$ref")({
  head: () => ({ meta: [{ title: "Your ticket — Jos Express" }] }),
  component: BookingPage,
});

function BookingPage() {
  const { ref } = Route.useParams();
  const auth = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const get = useServerFn(getBookingByRefFn);
  const cancel = useServerFn(cancelBookingFn);

  useEffect(() => {
    if (!auth.loading && !auth.user) {
      sessionStorage.setItem("jos.afterAuth", `/booking/${ref}`);
      navigate({ to: "/auth" });
    }
  }, [auth.loading, auth.user, navigate, ref]);

  const { data: booking, isLoading } = useQuery({
    queryKey: ["booking", ref],
    queryFn: () => get({ data: { reference: ref } }),
    enabled: !!auth.user,
  });

  const cancelMut = useMutation({
    mutationFn: () => cancel({ data: { reference: ref } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["booking", ref] }),
    onError: (err) => {
      if (isOfflineError(err)) {
        notifyQueuedForSync("cancellation");
      }
    },
  });

  if (isLoading || auth.loading) {
    return (
      <MobileShell>
        <MobileHeader title="Loading…" />
        <div className="grid h-32 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      </MobileShell>
    );
  }

  if (!booking) {
    return (
      <MobileShell>
        <MobileHeader title="Booking not found" />
        <div className="p-6 text-sm text-muted-foreground">
          We couldn't find a booking with that reference. <Link to="/tickets" className="text-primary">View your tickets</Link>.
        </div>
      </MobileShell>
    );
  }

  const onCancel = () => {
    // If offline but Background Sync is available, let the request through —
    // the service worker queues and replays it when the network returns.
    if (canQueueWhileOffline()) {
      if (!confirm("Cancel this booking? You're offline — we'll send the cancellation as soon as the connection returns. Refund reflects within 24h.")) return;
      cancelMut.mutate();
      return;
    }
    if (!requireOnline({
      action: "cancel this booking",
      retry: () => cancelMut.mutate(),
      fallback: { label: "View saved tickets", onClick: () => navigate({ to: "/tickets" }) },
    })) return;
    if (!confirm("Cancel this booking? Refund will reflect within 24h.")) return;
    cancelMut.mutate();
  };

  const dep = booking.depart_at ? new Date(booking.depart_at) : null;

  return (
    <MobileShell>
      <MobileHeader title="Booking confirmed" subtitle={booking.reference} />
      <div className="space-y-4 px-4 py-4">
        <div className="rounded-2xl bg-gradient-to-br from-primary to-secondary p-5 text-primary-foreground shadow-elevated">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider opacity-80">
            <CheckCircle2 className="h-4 w-4" /> {booking.status}
          </div>
          <p className="mt-3 font-display text-3xl font-bold leading-tight">{booking.from} → {booking.to}</p>
          <p className="mt-1 text-sm opacity-90">{dep ? dep.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : ""}</p>
          <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
            <div><p className="text-[10px] uppercase opacity-70">Seats</p><p className="font-display text-lg font-bold">{booking.seats.join(", ")}</p></div>
            <div><p className="text-[10px] uppercase opacity-70">Park</p><p className="font-display text-sm font-bold">{booking.park_name ?? "Jos Express"}</p></div>
            <div><p className="text-[10px] uppercase opacity-70">Total</p><p className="font-display text-lg font-bold">{formatNGN(booking.total)}</p></div>
          </div>
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <div className="flex items-center justify-center">
            <div className="grid h-44 w-44 place-items-center rounded-2xl bg-foreground p-3">
              <QrCode className="h-32 w-32 text-background" />
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">Show this QR at the boarding gate</p>
          <p className="text-center font-mono text-sm font-bold">{booking.reference}</p>
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h3 className="font-display text-sm font-bold">Park & boarding</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <Row icon={<Bus className="h-4 w-4" />} k="Park" v={booking.park_name ?? "—"} />
            <Row icon={<MapPin className="h-4 w-4" />} k="Address" v={booking.park_address ?? "—"} />
          </dl>
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h3 className="font-display text-sm font-bold">Passengers</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {booking.passengers.map((p) => (
              <li key={p.seat_no} className="flex justify-between border-b border-border pb-2 last:border-0">
                <span>{p.full_name}</span><span className="text-muted-foreground">Seat {p.seat_no}</span>
              </li>
            ))}
          </ul>
        </div>

        {booking.status !== "cancelled" && (
          <button onClick={onCancel} disabled={cancelMut.isPending} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-destructive/30 bg-card p-3 text-sm font-semibold text-destructive disabled:opacity-50">
            <X className="h-4 w-4" /> {cancelMut.isPending ? "Cancelling…" : "Cancel booking"}
          </button>
        )}

        <Link to="/tickets" className="block text-center text-sm font-semibold text-primary">View all tickets</Link>
      </div>
    </MobileShell>
  );
}

function Row({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="flex items-center gap-2 text-muted-foreground">{icon}{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}