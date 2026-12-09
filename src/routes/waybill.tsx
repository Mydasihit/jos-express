import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { listMyWaybillsFn } from "@/lib/waybills.functions";
import { Package, Plus, ArrowRight, Loader2 } from "lucide-react";
import { StatusPill } from "@/components/role-shell";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/waybill")({
  head: () => privatePage("Waybill"),
  component: WaybillIndex,
});

function WaybillIndex() {
  const list = useServerFn(listMyWaybillsFn);
  const { data, isLoading } = useQuery({ queryKey: ["waybills", "me"], queryFn: () => list() });
  const items = data ?? [];
  return (
    <MobileShell>
      <MobileHeader
        title="Waybill"
        subtitle="Send & track parcels"
        right={
          <Link
            to="/waybill/new"
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
          >
            <Plus className="h-3 w-3" /> New
          </Link>
        }
      />
      <div className="space-y-3 px-4 py-4">
        <div className="rounded-2xl bg-gradient-to-br from-accent to-primary p-5 text-primary-foreground shadow-card">
          <Package className="h-7 w-7" />
          <p className="mt-3 font-display text-xl font-bold leading-tight">
            Send anything along the route
          </p>
          <p className="mt-1 text-sm opacity-90">
            Documents, parcels and small packages handed to a verified driver.
          </p>
          <Link
            to="/waybill/new"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold"
          >
            Book a waybill <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading && (
          <div className="grid h-24 place-items-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {!isLoading && items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            No waybills yet. Start by booking one.
          </div>
        )}
        {items.map((w) => (
          <Link
            key={w.id}
            to="/waybill/$id"
            params={{ id: w.id }}
            className="block rounded-2xl bg-card p-4 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <StatusPill status={w.status} />
                  <span className="text-xs text-muted-foreground">{w.code}</span>
                </div>
                <p className="mt-2 font-display text-base font-bold">
                  {w.from_city} → {w.to_city}
                </p>
                <p className="text-xs text-muted-foreground">To {w.receiver_name}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </div>
          </Link>
        ))}
      </div>
    </MobileShell>
  );
}
