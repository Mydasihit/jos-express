import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MobileShell, MobileHeader } from "@/components/mobile-shell";
import { getWaybillFn } from "@/lib/waybills.functions";
import { formatNGN, formatDate } from "@/lib/format";
import { StatusPill } from "@/components/role-shell";
import { CheckCircle2, Circle, Truck, Package, Loader2 } from "lucide-react";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/waybill/$id")({
  head: () => privatePage("Track waybill"),
  component: WaybillDetail,
});

const STAGES = ["registered", "picked_up", "in_transit", "delivered"] as const;
const STAGE_LABEL: Record<string, string> = {
  registered: "Registered",
  picked_up: "Picked Up",
  in_transit: "In Transit",
  delivered: "Delivered",
};

function WaybillDetail() {
  const { id } = Route.useParams();
  const fetchWaybill = useServerFn(getWaybillFn);
  const { data: w, isLoading } = useQuery({
    queryKey: ["waybill", id],
    queryFn: () => fetchWaybill({ data: { id } }),
  });
  if (isLoading) {
    return (
      <MobileShell>
        <MobileHeader title="Track waybill" />
        <div className="grid h-40 place-items-center text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      </MobileShell>
    );
  }
  if (!w) {
    return (
      <MobileShell>
        <MobileHeader title="Waybill not found" />
        <div className="p-6 text-sm text-muted-foreground">
          <Link to="/waybill" className="text-primary">
            Back to waybills
          </Link>
          .
        </div>
      </MobileShell>
    );
  }
  const idx = STAGES.indexOf(w.status as (typeof STAGES)[number]);
  const events: Array<{ status: string; at: string; note: string | null }> = w.events ?? [];

  return (
    <MobileShell>
      <MobileHeader title="Track waybill" subtitle={w.code} />
      <div className="space-y-4 px-4 py-4">
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <div className="flex items-center justify-between">
            <StatusPill status={STAGE_LABEL[w.status] ?? w.status} />
            <span className="font-display text-lg font-bold text-primary">{formatNGN(w.fee)}</span>
          </div>
          <p className="mt-3 font-display text-xl font-bold">
            {w.from_city} → {w.to_city}
          </p>
          <p className="text-xs text-muted-foreground">
            {w.description || "Parcel"} · {w.weight_kg}kg
          </p>
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-card">
          <h3 className="font-display text-sm font-bold">Delivery timeline</h3>
          <ol className="mt-4 space-y-4">
            {STAGES.map((s, i) => {
              const done = i <= idx;
              const Icon =
                i === STAGES.length - 1
                  ? CheckCircle2
                  : i === 2
                    ? Truck
                    : i === 1
                      ? Package
                      : Circle;
              const stageEvent = events.find((e) => e.status === s);
              return (
                <li key={s} className="flex items-start gap-3">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className={`text-sm font-semibold ${done ? "" : "text-muted-foreground"}`}>
                      {STAGE_LABEL[s]}
                    </p>
                    {stageEvent && (
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(stageEvent.at)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-card p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Sender
            </p>
            <p className="mt-1 font-display text-sm font-bold">{w.sender_name || "—"}</p>
            <p className="text-xs text-muted-foreground">{w.sender_phone}</p>
            {w.sender_address && <p className="mt-1 text-xs">{w.sender_address}</p>}
          </div>
          <div className="rounded-2xl bg-card p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Receiver
            </p>
            <p className="mt-1 font-display text-sm font-bold">{w.receiver_name || "—"}</p>
            <p className="text-xs text-muted-foreground">{w.receiver_phone}</p>
            {w.receiver_address && <p className="mt-1 text-xs">{w.receiver_address}</p>}
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
