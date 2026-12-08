import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, StatusPill } from "@/components/role-shell";
import { getDriverOverviewFn } from "@/lib/dashboards.functions";

export const Route = createFileRoute("/driver/vehicle")({
  component: DriverVehicle,
});

function DriverVehicle() {
  const fetchOverview = useServerFn(getDriverOverviewFn);
  const { data } = useQuery({ queryKey: ["driver", "overview"], queryFn: () => fetchOverview() });
  const v = data?.vehicle;
  if (!v) {
    return (
      <>
        <PageHeader title="My vehicle" />
        <div className="p-6">
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            No vehicle assigned yet. Contact your park admin to be linked to a vehicle.
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader title="My vehicle" subtitle={`${v.type} · ${v.plate}`} />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-card p-5 shadow-card">
            <h3 className="font-display text-sm font-bold">Vehicle details</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <Row k="Plate" v={v.plate} />
              <Row k="Type" v={v.type} />
              <Row k="Capacity" v={`${v.capacity} seats`} />
              <Row k="Status" v="" right={<StatusPill status="Verified" />} />
            </dl>
          </div>
          <div className="rounded-2xl bg-card p-5 shadow-card">
            <h3 className="font-display text-sm font-bold">Documents</h3>
            <p className="mt-3 text-sm text-muted-foreground">
              Document tracking (roadworthiness, insurance, inspections) is coming soon. For now,
              keep hard copies on you at all times.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ k, v, right }: { k: string; v: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium">{right ?? v}</dd>
    </div>
  );
}
