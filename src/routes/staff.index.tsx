import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard, DataTable, StatusPill } from "@/components/role-shell";
import { formatNGN } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getStaffTodayFn } from "@/lib/dashboards.functions";

export const Route = createFileRoute("/staff/")({
  component: StaffHome,
});

function StaffHome() {
  const fn = useServerFn(getStaffTodayFn);
  const { data: todays = [], isLoading } = useQuery({
    queryKey: ["staff", "today"],
    queryFn: () => fn(),
  });
  const seatsSold = todays.reduce((s, t) => s + t.seats_taken, 0);
  const revenue = todays.reduce((s, t) => s + t.fare * t.seats_taken, 0);

  return (
    <>
      <PageHeader title="Today at the park" subtitle="Jos Main Park · Bauchi Rd" />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            tone="primary"
            label="Departures"
            value={todays.length.toString()}
            sub="Scheduled"
          />
          <StatCard label="Seats sold" value={seatsSold.toString()} />
          <StatCard tone="accent" label="Walk-ins" value="—" sub="Coming soon" />
          <StatCard tone="success" label="Revenue" value={formatNGN(revenue)} />
        </div>

        <div>
          <h2 className="mb-3 font-display text-lg font-bold">Departure board</h2>
          <DataTable
            rows={todays}
            empty={isLoading ? "Loading departures…" : "No departures today."}
            columns={[
              {
                key: "dep",
                label: "Time",
                render: (r) => (
                  <span className="font-display text-base font-bold">
                    {new Date(r.depart_at).toLocaleTimeString("en-NG", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                ),
              },
              { key: "route", label: "Route", render: (r) => `${r.from} → ${r.to}` },
              { key: "park", label: "Park", render: (r) => r.park_name ?? "—" },
              { key: "seats", label: "Seats", render: (r) => `${r.seats_taken}/${r.capacity}` },
              { key: "fare", label: "Fare", render: (r) => formatNGN(r.fare) },
              { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
            ]}
          />
        </div>
      </div>
    </>
  );
}
