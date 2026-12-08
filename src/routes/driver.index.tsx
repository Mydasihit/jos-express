import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard, DataTable, StatusPill } from "@/components/role-shell";
import { formatNGN } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getDriverOverviewFn } from "@/lib/dashboards.functions";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/driver/")({
  component: DriverHome,
});

function DriverHome() {
  const { user } = useAuth();
  const fn = useServerFn(getDriverOverviewFn);
  const { data, isLoading } = useQuery({
    queryKey: ["driver", "overview"],
    queryFn: () => fn(),
    enabled: !!user,
  });
  const driver = data?.driver ?? null;
  const vehicle = data?.vehicle ?? null;
  const upcoming = data?.upcoming ?? [];
  const fullName =
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email?.split("@")[0] ??
    "Driver";

  return (
    <>
      <PageHeader
        title={`Welcome, ${fullName.split(" ")[0]}`}
        subtitle={vehicle ? `${vehicle.type} · ${vehicle.plate}` : "No vehicle assigned yet"}
      />
      <div className="space-y-6 p-6">
        {!isLoading && !driver && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
            Your driver profile hasn't been set up yet. Contact your park admin to get onboarded.
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            tone="primary"
            label="Today's trips"
            value={(data?.todayCount ?? 0).toString()}
            sub="Scheduled"
          />
          <StatCard label="Upcoming" value={upcoming.length.toString()} sub="Trips" />
          <StatCard
            tone="accent"
            label="Rating"
            value={(driver?.rating ?? 0).toFixed(1)}
            sub={`${driver?.trips_count ?? 0} total trips`}
          />
          <StatCard
            tone="success"
            label="Estimated earnings"
            value={formatNGN(data?.estimatedEarnings ?? 0)}
            sub="Upcoming"
          />
        </div>

        <div>
          <h2 className="mb-3 font-display text-lg font-bold">Upcoming departures</h2>
          <DataTable
            rows={upcoming}
            empty={isLoading ? "Loading…" : "No upcoming trips."}
            columns={[
              {
                key: "route",
                label: "Route",
                render: (r) => (
                  <span className="font-semibold">
                    {r.from} → {r.to}
                  </span>
                ),
              },
              { key: "date", label: "Date", render: (r) => new Date(r.depart_at).toDateString() },
              {
                key: "dep",
                label: "Departure",
                render: (r) =>
                  new Date(r.depart_at).toLocaleTimeString("en-NG", {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
              },
              { key: "seats", label: "Seats", render: (r) => `${r.seats_taken}/${r.capacity}` },
              { key: "fare", label: "Fare", render: (r) => formatNGN(r.fare) },
              { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
            ]}
          />
        </div>

        <div className="rounded-2xl bg-card p-5 shadow-card">
          <h3 className="font-display text-sm font-bold">Verification</h3>
          <div className="mt-3 space-y-2 text-sm">
            <Row
              k="Identity"
              v={driver ? (driver.verification === "verified" ? "Verified" : "Pending") : "—"}
            />
            <Row k="Driver's licence" v={driver?.license_no ?? "—"} />
            <Row k="Vehicle" v={vehicle ? `${vehicle.type} · ${vehicle.plate}` : "Not assigned"} />
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}
