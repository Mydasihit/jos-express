import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getMyBookingsFn } from "@/lib/bookings.functions";
import { formatNGN } from "@/lib/format";
import { useAuth } from "@/hooks/use-auth";
import { StatusPill } from "@/components/role-shell";
import { Ticket, ArrowRight, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tickets")({
  head: () => ({ meta: [{ title: "My tickets — Jos Express" }] }),
  component: TicketsPage,
});

function TicketsPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const list = useServerFn(getMyBookingsFn);

  useEffect(() => {
    if (!auth.loading && !auth.user) {
      sessionStorage.setItem("jos.afterAuth", "/tickets");
      navigate({ to: "/auth" });
    }
  }, [auth.loading, auth.user, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => list(),
    enabled: !!auth.user,
  });

  const bookings = data ?? [];

  return (
    <MobileShell>
      <MobileHeader title="My tickets" subtitle={`${bookings.length} booking${bookings.length === 1 ? "" : "s"}`} />
      <div className="space-y-3 px-4 py-4">
        {(isLoading || auth.loading) && (
          <div className="grid h-32 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        )}
        {!isLoading && bookings.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <Ticket className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No tickets yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Search a route to book your first trip.</p>
            <Link to="/" className="mt-4 inline-block rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">Find departures</Link>
          </div>
        )}
        {bookings.map((b) => {
          const dep = b.depart_at ? new Date(b.depart_at) : null;
          return (
            <Link key={b.reference} to="/booking/$ref" params={{ ref: b.reference }} className="block rounded-2xl bg-card p-4 shadow-card active:scale-[0.99]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2"><StatusPill status={b.status} /><span className="text-xs text-muted-foreground">{b.reference}</span></div>
                  <p className="mt-2 font-display text-lg font-bold">{b.from} → {b.to}</p>
                  <p className="text-xs text-muted-foreground">
                    {dep ? dep.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : ""} · Seat {b.seats.join(", ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-base font-bold text-primary">{formatNGN(b.total)}</p>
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