import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader, DataTable, StatusPill } from "@/components/role-shell";
import { parkListDeparturesFn } from "@/lib/drivers.functions";
import { formatDate, formatTime } from "@/lib/format";

export const Route = createFileRoute("/park/departures")({
  component: ParkDepartures,
});

function ParkDepartures() {
  const list = useServerFn(parkListDeparturesFn);
  const { data = [] } = useQuery({ queryKey: ["park", "departures"], queryFn: () => list() });
  return (
    <>
      <PageHeader title="Departures" subtitle="All scheduled & past trips" />
      <div className="p-6">
        <DataTable
          rows={data}
          empty="No departures yet."
          columns={[
            {
              key: "date",
              label: "Date",
              render: (r) => formatDate(r.depart_at, { dateStyle: "medium" }),
            },
            { key: "dep", label: "Time", render: (r) => formatTime(r.depart_at) },
            { key: "route", label: "Route", render: (r) => `${r.from} → ${r.to}` },
            { key: "park", label: "Park", render: (r) => r.park_name },
            { key: "veh", label: "Vehicle", render: (r) => r.vehicle_plate },
            { key: "seats", label: "Seats", render: (r) => `${r.seats_taken}/${r.capacity}` },
            { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
          ]}
        />
      </div>
    </>
  );
}
